//! Spark — anti-scam milestone crowdfunding on Solana with on-chain Protocol Treasury.
//!
//! Flow:
//!   1. A founder launches a campaign (PDA) with a funding goal, category, and deadline.
//!      An on-chain mathematical analyzer computes 3 anti-scam tranches (Start / MVP / Final)
//!      and a verification window based on category startup cost, goal size, and duration.
//!   2. Backers donate SOL into the campaign PDA escrow.
//!   3. Goal reached -> the founder can immediately withdraw ONLY Tranche 1 (Start, 18–35%).
//!      A success-only protocol fee (default 2.5%, hard-capped at 10%) is routed atomically
//!      into the global Treasury PDA (`seeds = [b"treasury"]`). Failed or frozen refunds pay 0% fee.
//!   4. To unlock Tranche 2 (MVP) and Tranche 3 (Final), the founder must publish Proof of Work
//!      (`submit_milestone_proof`). Backers vote stake-weighted (`vote_milestone`):
//!      - >50% SOL approves -> tranche unlocks instantly.
//!      - Review window expires without >50% veto -> tranche unlocks optimistically.
//!      - >50% SOL flags scam (veto) OR founder abandons past milestone_deadline ->
//!        campaign freezes (`frozen = true`) and backers reclaim a proportional refund
//!        of all remaining SOL in escrow (`refund`).
//!   5. Treasury Admin can update protocol fee (0–10%), toggle fee pause, transfer admin rights,
//!      and withdraw/distribute collected SOL fees to any single or multiple recipient wallets.
use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F");

pub const MAX_TITLE: usize = 64;
pub const MAX_DESCRIPTION: usize = 600;
pub const MAX_IMAGE_URL: usize = 200;
pub const MAX_MESSAGE: usize = 140;
pub const MAX_UPDATE: usize = 500;
pub const MAX_PROOF_SUMMARY: usize = 280;
pub const MAX_PROOF_URL: usize = 200;
pub const MAX_CATEGORY: u8 = 7;

/// 0.01 SOL
pub const MIN_GOAL: u64 = 10_000_000;
/// 0.001 SOL
pub const MIN_DONATION: u64 = 1_000_000;
/// 1 minute (short on purpose so demos can show the full lifecycle).
pub const MIN_DURATION: i64 = 60;
/// 90 days
pub const MAX_DURATION: i64 = 90 * 24 * 60 * 60;
/// Basis points denominator (100.00%)
pub const BPS_DENOM: u16 = 10_000;
/// Hard on-chain protocol fee cap: 10.00% (1000 bps) so admin cannot rug founders.
pub const MAX_FEE_BPS: u16 = 1_000;
/// Default success-only protocol fee: 2.50% (250 bps).
pub const DEFAULT_FEE_BPS: u16 = 250;

/// Milestone states
pub const MS_IDLE: u8 = 0;
pub const MS_IN_REVIEW: u8 = 1;
pub const MS_APPROVED: u8 = 2;

/// Deterministic on-chain mathematical analyzer.
/// Returns (tranche1_bps, tranche2_bps, tranche3_bps, review_window_sec).
pub fn analyze_tranches(category: u8, goal: u64, duration: i64) -> (u16, u16, u16, i64) {
    // Base startup capital requirement by project category (bps)
    let base_bps: i32 = match category {
        0 => 3000, // Technology: infra & prototyping
        1 => 2500, // Art & Design
        2 => 2500, // Music
        3 => 3200, // Games: assets & engine pipeline
        4 => 2000, // Community
        5 => 2200, // Education
        6 => 2800, // Environment: hardware/fieldwork
        7 => 2500, // Charity & Health
        _ => 2500,
    };

    // Anti-scam risk cap: larger funding goals get a tighter start tranche %
    let goal_adj: i32 = if goal <= 1_000_000_000 {
        0 // <= 1 SOL
    } else if goal <= 10_000_000_000 {
        -200 // <= 10 SOL
    } else if goal <= 50_000_000_000 {
        -500 // <= 50 SOL
    } else {
        -800 // > 50 SOL
    };

    // Duration adjustment
    let dur_adj: i32 = if duration <= 86_400 {
        200
    } else if duration >= 14 * 86_400 {
        -200
    } else {
        0
    };

    let t1 = (base_bps + goal_adj + dur_adj).clamp(1800, 3500) as u16;
    let t2: u16 = if t1 >= 2800 { 3500 } else { 4000 };
    let t3: u16 = BPS_DENOM - t1 - t2;

    // Review window (short for demo campaigns, longer for standard campaigns)
    let review_window: i64 = if duration <= 3600 {
        120 // 2 minutes for quick devnet demos
    } else if duration <= 7 * 86_400 {
        300 // 5 minutes
    } else {
        600 // 10 minutes
    };

    (t1, t2, t3, review_window)
}

/// Computes `(protocol_fee, creator_payout)` from gross tranche withdrawal.
pub fn compute_protocol_fee(gross_amount: u64, fee_bps: u16, paused: bool) -> Result<(u64, u64)> {
    if paused || fee_bps == 0 {
        return Ok((0, gross_amount));
    }
    let fee = ((gross_amount as u128)
        .checked_mul(fee_bps as u128)
        .ok_or(SparkError::Overflow)?
        / (BPS_DENOM as u128)) as u64;
    let creator_payout = gross_amount
        .checked_sub(fee)
        .ok_or(SparkError::Overflow)?;
    Ok((fee, creator_payout))
}

/// Computes exact backer refund payout:
///   - `withdrawn == 0` -> 100% full refund
///   - `withdrawn > 0` (frozen after partial tranche) -> proportional share of remaining escrow
pub fn compute_refund_payout(
    contrib_amount: u64,
    raised: u64,
    withdrawn: u64,
    already_refunded: u64,
) -> Result<u64> {
    if withdrawn == 0 {
        return Ok(contrib_amount);
    }
    let remaining_pool = raised.saturating_sub(withdrawn);
    let vault_left = remaining_pool.saturating_sub(already_refunded);
    let share = ((contrib_amount as u128)
        .checked_mul(remaining_pool as u128)
        .ok_or(SparkError::Overflow)?
        / (raised.max(1) as u128)) as u64;
    Ok(share.min(vault_left))
}

#[program]
pub mod spark {
    use super::*;

    // -----------------------------------------------------------------------
    // Platform Treasury & Admin Governance
    // -----------------------------------------------------------------------

    /// Initializes the singleton protocol Treasury PDA (`seeds = [b"treasury"]`).
    pub fn init_treasury(ctx: Context<InitTreasury>, fee_bps: u16) -> Result<()> {
        require!(fee_bps <= MAX_FEE_BPS, SparkError::FeeTooHigh);
        let treasury = &mut ctx.accounts.treasury;
        treasury.admin = ctx.accounts.admin.key();
        treasury.fee_bps = fee_bps;
        treasury.total_collected = 0;
        treasury.total_withdrawn = 0;
        treasury.available_fees = 0;
        treasury.payouts_count = 0;
        treasury.paused = false;
        treasury.bump = ctx.bumps.treasury;

        emit!(TreasuryUpdated {
            treasury: treasury.key(),
            admin: treasury.admin,
            fee_bps,
            paused: false,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    /// Admin updates protocol fee percentage (0..=1000 bps / 0%..10%) or pauses fee collection.
    pub fn update_treasury(ctx: Context<AdminOnly>, fee_bps: u16, paused: bool) -> Result<()> {
        require!(fee_bps <= MAX_FEE_BPS, SparkError::FeeTooHigh);
        let treasury = &mut ctx.accounts.treasury;
        treasury.fee_bps = fee_bps;
        treasury.paused = paused;

        emit!(TreasuryUpdated {
            treasury: treasury.key(),
            admin: treasury.admin,
            fee_bps,
            paused,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    /// Admin withdraws collected protocol fees from Treasury PDA to any recipient wallet.
    /// Multiple `withdraw_fees` instructions can be batched into 1 atomic transaction to split
    /// payouts across multiple wallets (Ops / Marketing / Reserve / Founders).
    pub fn withdraw_fees(ctx: Context<WithdrawFees>, amount: u64) -> Result<()> {
        require!(amount > 0, SparkError::NothingToWithdraw);
        let treasury = &mut ctx.accounts.treasury;
        require!(
            amount <= treasury.available_fees,
            SparkError::InsufficientTreasuryFees
        );

        treasury.available_fees = treasury
            .available_fees
            .checked_sub(amount)
            .ok_or(SparkError::Overflow)?;
        treasury.total_withdrawn = treasury
            .total_withdrawn
            .checked_add(amount)
            .ok_or(SparkError::Overflow)?;

        move_lamports(
            &treasury.to_account_info(),
            &ctx.accounts.recipient.to_account_info(),
            amount,
        )?;

        emit!(FeeWithdrawn {
            treasury: treasury.key(),
            admin: ctx.accounts.admin.key(),
            recipient: ctx.accounts.recipient.key(),
            amount,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    /// Admin transfers Treasury governance authority to a new admin wallet.
    pub fn transfer_admin(ctx: Context<AdminOnly>, new_admin: Pubkey) -> Result<()> {
        require!(new_admin != Pubkey::default(), SparkError::InvalidAdmin);
        let treasury = &mut ctx.accounts.treasury;
        let previous_admin = treasury.admin;
        treasury.admin = new_admin;

        emit!(AdminTransferred {
            treasury: treasury.key(),
            previous_admin,
            new_admin,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    // -----------------------------------------------------------------------
    // Crowdfunding & Anti-Scam Milestone Escrow
    // -----------------------------------------------------------------------

    pub fn create_campaign(
        ctx: Context<CreateCampaign>,
        id: u64,
        title: String,
        description: String,
        image_url: String,
        category: u8,
        goal: u64,
        deadline: i64,
    ) -> Result<()> {
        require!(
            !title.trim().is_empty() && title.len() <= MAX_TITLE,
            SparkError::InvalidTitle
        );
        require!(
            description.len() <= MAX_DESCRIPTION,
            SparkError::DescriptionTooLong
        );
        require!(image_url.len() <= MAX_IMAGE_URL, SparkError::ImageUrlTooLong);
        require!(category <= MAX_CATEGORY, SparkError::InvalidCategory);
        require!(goal >= MIN_GOAL, SparkError::GoalTooSmall);

        let now = Clock::get()?.unix_timestamp;
        require!(
            deadline >= now + MIN_DURATION && deadline <= now + MAX_DURATION,
            SparkError::InvalidDeadline
        );

        let duration = deadline - now;
        let (t1, t2, t3, review_window) = analyze_tranches(category, goal, duration);

        let campaign = &mut ctx.accounts.campaign;
        campaign.creator = ctx.accounts.creator.key();
        campaign.id = id;
        campaign.title = title;
        campaign.description = description;
        campaign.image_url = image_url;
        campaign.category = category;
        campaign.goal = goal;
        campaign.raised = 0;
        campaign.withdrawn = 0;
        campaign.refunded = 0;
        campaign.donors_count = 0;
        campaign.refunded_donors = 0;
        campaign.updates_count = 0;
        campaign.created_at = now;
        campaign.deadline = deadline;
        campaign.cancelled = false;
        campaign.frozen = false;
        campaign.tranche1_bps = t1;
        campaign.tranche2_bps = t2;
        campaign.tranche3_bps = t3;
        campaign.current_milestone = 0;
        campaign.milestone_state = MS_IDLE;
        campaign.review_window = review_window;
        campaign.review_ends_at = 0;
        campaign.milestone_deadline = 0;
        campaign.approve_votes = 0;
        campaign.veto_votes = 0;
        campaign.proof_summary = String::new();
        campaign.proof_url = String::new();
        campaign.bump = ctx.bumps.campaign;

        emit!(CampaignCreated {
            campaign: campaign.key(),
            creator: campaign.creator,
            goal,
            deadline,
            tranche1_bps: t1,
            tranche2_bps: t2,
            tranche3_bps: t3,
            timestamp: now,
        });
        Ok(())
    }

    pub fn donate(ctx: Context<Donate>, amount: u64, message: String) -> Result<()> {
        require!(amount >= MIN_DONATION, SparkError::DonationTooSmall);
        require!(message.len() <= MAX_MESSAGE, SparkError::MessageTooLong);

        let now = Clock::get()?.unix_timestamp;
        require!(!ctx.accounts.campaign.cancelled, SparkError::CampaignCancelled);
        require!(!ctx.accounts.campaign.frozen, SparkError::CampaignFrozen);
        require!(
            ctx.accounts.campaign.current_milestone < 3,
            SparkError::CampaignCompleted
        );
        require!(now < ctx.accounts.campaign.deadline, SparkError::CampaignEnded);

        // Move SOL from the backer into the campaign PDA (the escrow) via CPI.
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.donor.to_account_info(),
                    to: ctx.accounts.campaign.to_account_info(),
                },
            ),
            amount,
        )?;

        let campaign_key = ctx.accounts.campaign.key();
        let donor_key = ctx.accounts.donor.key();
        let campaign = &mut ctx.accounts.campaign;
        let contribution = &mut ctx.accounts.contribution;

        // First donation from this wallet -> initialise the receipt.
        if contribution.donor == Pubkey::default() {
            contribution.campaign = campaign_key;
            contribution.donor = donor_key;
            contribution.amount = 0;
            contribution.donations_count = 0;
            contribution.first_at = now;
            contribution.last_voted_milestone = 0;
            contribution.bump = ctx.bumps.contribution;
            campaign.donors_count = campaign
                .donors_count
                .checked_add(1)
                .ok_or(SparkError::Overflow)?;
        }

        contribution.amount = contribution
            .amount
            .checked_add(amount)
            .ok_or(SparkError::Overflow)?;
        contribution.donations_count = contribution
            .donations_count
            .checked_add(1)
            .ok_or(SparkError::Overflow)?;
        contribution.last_at = now;

        campaign.raised = campaign
            .raised
            .checked_add(amount)
            .ok_or(SparkError::Overflow)?;

        emit!(DonationMade {
            campaign: campaign_key,
            donor: donor_key,
            amount,
            total_raised: campaign.raised,
            message,
            timestamp: now,
        });
        Ok(())
    }

    /// Withdraws the currently unlocked milestone tranche and routes the success-only
    /// protocol fee into the global Treasury PDA:
    ///   - Milestone 0 (Start tranche, 18-35%): unlocks immediately once `raised >= goal`.
    ///   - Milestone 1 (MVP) & Milestone 2 (Final): require Proof of Work submitted and either
    ///     >50% stake-weighted approval OR review window elapsed without >50% scam veto.
    pub fn withdraw(ctx: Context<Withdraw>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let campaign = &mut ctx.accounts.campaign;
        let treasury = &mut ctx.accounts.treasury;

        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);
        require!(campaign.raised >= campaign.goal, SparkError::GoalNotReached);
        require!(campaign.current_milestone < 3, SparkError::AlreadyWithdrawn);

        let milestone = campaign.current_milestone;
        if milestone > 0 {
            let majority_approved = campaign.milestone_state == MS_APPROVED;
            let optimistic_passed = campaign.milestone_state == MS_IN_REVIEW
                && now >= campaign.review_ends_at
                && (campaign.veto_votes as u128) * 2 <= (campaign.raised as u128);
            require!(
                majority_approved || optimistic_passed,
                SparkError::MilestoneNotUnlocked
            );
        }

        let cum_bps: u16 = match milestone {
            0 => campaign.tranche1_bps,
            1 => campaign.tranche1_bps + campaign.tranche2_bps,
            _ => BPS_DENOM,
        };

        let unlocked = ((campaign.raised as u128)
            .checked_mul(cum_bps as u128)
            .ok_or(SparkError::Overflow)?
            / (BPS_DENOM as u128)) as u64;

        let gross_amount = unlocked
            .checked_sub(campaign.withdrawn)
            .ok_or(SparkError::Overflow)?;
        require!(gross_amount > 0, SparkError::NothingToWithdraw);

        let (fee_amount, creator_payout) =
            compute_protocol_fee(gross_amount, treasury.fee_bps, treasury.paused)?;

        campaign.withdrawn = campaign
            .withdrawn
            .checked_add(gross_amount)
            .ok_or(SparkError::Overflow)?;
        campaign.current_milestone = milestone + 1;
        campaign.milestone_state = MS_IDLE;
        campaign.approve_votes = 0;
        campaign.veto_votes = 0;
        campaign.review_ends_at = 0;

        // Set next milestone deadline for anti-ghosting protection
        if campaign.current_milestone < 3 {
            let base_dur = (campaign.deadline - campaign.created_at).max(600);
            campaign.milestone_deadline = now
                .checked_add(base_dur)
                .ok_or(SparkError::Overflow)?;
        } else {
            campaign.milestone_deadline = 0;
        }

        if creator_payout > 0 {
            move_lamports(
                &campaign.to_account_info(),
                &ctx.accounts.creator.to_account_info(),
                creator_payout,
            )?;
        }

        if fee_amount > 0 {
            move_lamports(
                &campaign.to_account_info(),
                &treasury.to_account_info(),
                fee_amount,
            )?;
            treasury.total_collected = treasury
                .total_collected
                .checked_add(fee_amount)
                .ok_or(SparkError::Overflow)?;
            treasury.available_fees = treasury
                .available_fees
                .checked_add(fee_amount)
                .ok_or(SparkError::Overflow)?;
            treasury.payouts_count = treasury
                .payouts_count
                .checked_add(1)
                .ok_or(SparkError::Overflow)?;

            emit!(FeeCollected {
                campaign: campaign.key(),
                treasury: treasury.key(),
                milestone,
                gross_amount,
                fee_amount,
                creator_payout,
                fee_bps: treasury.fee_bps,
                timestamp: now,
            });
        }

        emit!(FundsWithdrawn {
            campaign: campaign.key(),
            creator: campaign.creator,
            milestone,
            amount: creator_payout,
            fee: fee_amount,
            timestamp: now,
        });
        Ok(())
    }

    /// Founder publishes Proof of Work (summary + link) to unlock review for Milestone 1 or 2.
    pub fn submit_milestone_proof(
        ctx: Context<CreatorOnly>,
        summary: String,
        proof_url: String,
    ) -> Result<()> {
        require!(
            !summary.trim().is_empty() && summary.len() <= MAX_PROOF_SUMMARY,
            SparkError::InvalidProof
        );
        require!(
            proof_url.len() <= MAX_PROOF_URL,
            SparkError::ProofUrlTooLong
        );

        let now = Clock::get()?.unix_timestamp;
        let campaign = &mut ctx.accounts.campaign;
        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);
        require!(campaign.raised >= campaign.goal, SparkError::GoalNotReached);
        require!(
            campaign.current_milestone == 1 || campaign.current_milestone == 2,
            SparkError::InvalidMilestoneStage
        );
        require!(
            campaign.milestone_state == MS_IDLE,
            SparkError::ProofAlreadySubmitted
        );

        campaign.proof_summary = summary.clone();
        campaign.proof_url = proof_url.clone();
        campaign.milestone_state = MS_IN_REVIEW;
        campaign.review_ends_at = now
            .checked_add(campaign.review_window)
            .ok_or(SparkError::Overflow)?;
        campaign.approve_votes = 0;
        campaign.veto_votes = 0;

        emit!(MilestoneProofSubmitted {
            campaign: campaign.key(),
            milestone: campaign.current_milestone,
            summary,
            proof_url,
            review_ends_at: campaign.review_ends_at,
            timestamp: now,
        });
        Ok(())
    }

    /// Stake-weighted backer vote during milestone review:
    ///   - `approve = true`: confirms work; >50% SOL unlocks tranche immediately.
    ///   - `approve = false`: flags scam / veto; >50% SOL freezes campaign & opens refunds.
    pub fn vote_milestone(ctx: Context<BackerAction>, approve: bool) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let campaign = &mut ctx.accounts.campaign;
        let contribution = &mut ctx.accounts.contribution;

        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);
        require!(
            campaign.milestone_state == MS_IN_REVIEW,
            SparkError::NotInReview
        );
        require!(contribution.amount > 0, SparkError::Unauthorized);
        require!(
            contribution.last_voted_milestone < campaign.current_milestone,
            SparkError::AlreadyVoted
        );

        contribution.last_voted_milestone = campaign.current_milestone;
        let weight = contribution.amount;

        if approve {
            campaign.approve_votes = campaign
                .approve_votes
                .checked_add(weight)
                .ok_or(SparkError::Overflow)?;
            if (campaign.approve_votes as u128) * 2 > (campaign.raised as u128) {
                campaign.milestone_state = MS_APPROVED;
            }
        } else {
            campaign.veto_votes = campaign
                .veto_votes
                .checked_add(weight)
                .ok_or(SparkError::Overflow)?;
            if (campaign.veto_votes as u128) * 2 > (campaign.raised as u128) {
                campaign.frozen = true;
                emit!(CampaignFrozen {
                    campaign: campaign.key(),
                    milestone: campaign.current_milestone,
                    veto_votes: campaign.veto_votes,
                    raised: campaign.raised,
                    timestamp: now,
                });
            }
        }

        emit!(MilestoneVoted {
            campaign: campaign.key(),
            donor: ctx.accounts.donor.key(),
            milestone: campaign.current_milestone,
            approve,
            weight,
            approve_votes: campaign.approve_votes,
            veto_votes: campaign.veto_votes,
            timestamp: now,
        });
        Ok(())
    }

    /// Anti-ghosting protection: if the founder withdrew a tranche and failed to publish
    /// Proof of Work before `milestone_deadline`, any backer can freeze the remaining escrow.
    pub fn freeze_campaign(ctx: Context<BackerAction>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let campaign = &mut ctx.accounts.campaign;
        let contribution = &ctx.accounts.contribution;

        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);
        require!(contribution.amount > 0, SparkError::Unauthorized);
        require!(
            campaign.current_milestone >= 1 && campaign.current_milestone < 3,
            SparkError::InvalidMilestoneStage
        );
        require!(
            campaign.milestone_state == MS_IDLE
                && campaign.milestone_deadline > 0
                && now >= campaign.milestone_deadline,
            SparkError::CannotFreezeYet
        );

        campaign.frozen = true;
        emit!(CampaignFrozen {
            campaign: campaign.key(),
            milestone: campaign.current_milestone,
            veto_votes: campaign.veto_votes,
            raised: campaign.raised,
            timestamp: now,
        });
        Ok(())
    }

    pub fn cancel_campaign(ctx: Context<CreatorOnly>) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);
        require!(campaign.withdrawn == 0, SparkError::AlreadyWithdrawn);
        campaign.cancelled = true;

        emit!(CampaignCancelled {
            campaign: campaign.key(),
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    pub fn post_update(ctx: Context<CreatorOnly>, content: String) -> Result<()> {
        require!(
            !content.trim().is_empty() && content.len() <= MAX_UPDATE,
            SparkError::InvalidUpdate
        );
        let campaign = &mut ctx.accounts.campaign;
        require!(!campaign.cancelled, SparkError::CampaignCancelled);
        require!(!campaign.frozen, SparkError::CampaignFrozen);

        campaign.updates_count = campaign
            .updates_count
            .checked_add(1)
            .ok_or(SparkError::Overflow)?;

        emit!(CampaignUpdatePosted {
            campaign: campaign.key(),
            index: campaign.updates_count,
            content,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    /// Backer refund (0% protocol fee):
    ///   - Goal missed or cancelled (`withdrawn == 0`): 100% full refund + receipt rent.
    ///   - Frozen by anti-scam veto / abandonment (`withdrawn > 0`): proportional share of
    ///     all remaining unspent SOL in escrow + receipt rent.
    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let campaign = &mut ctx.accounts.campaign;
        require!(campaign.is_refundable(now), SparkError::RefundNotAvailable);

        let payout = compute_refund_payout(
            ctx.accounts.contribution.amount,
            campaign.raised,
            campaign.withdrawn,
            campaign.refunded,
        )?;

        campaign.refunded = campaign
            .refunded
            .checked_add(payout)
            .ok_or(SparkError::Overflow)?;
        campaign.refunded_donors = campaign
            .refunded_donors
            .checked_add(1)
            .ok_or(SparkError::Overflow)?;

        if payout > 0 {
            move_lamports(
                &campaign.to_account_info(),
                &ctx.accounts.donor.to_account_info(),
                payout,
            )?;
        }

        emit!(RefundIssued {
            campaign: campaign.key(),
            donor: ctx.accounts.donor.key(),
            amount: payout,
            timestamp: now,
        });
        // Receipt account closed by `close = donor`, returning its rent to the backer.
        Ok(())
    }

    pub fn close_campaign(ctx: Context<CloseCampaign>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let c = &ctx.accounts.campaign;

        let succeeded_and_paid_out = !c.cancelled
            && !c.frozen
            && c.raised >= c.goal
            && c.withdrawn == c.raised
            && (c.current_milestone >= 3 || now >= c.deadline);
        let failed_or_frozen_and_refunded =
            c.is_refundable(now) && c.refunded_donors == c.donors_count;

        require!(
            succeeded_and_paid_out || failed_or_frozen_and_refunded,
            SparkError::CannotClose
        );
        // Account closed (rent returned to creator) by `close = creator`.
        Ok(())
    }
}

/// Moves lamports out of a program-owned PDA account while preserving rent-exemption.
fn move_lamports(from: &AccountInfo, to: &AccountInfo, amount: u64) -> Result<()> {
    let from_balance = from.lamports();
    let new_from = from_balance
        .checked_sub(amount)
        .ok_or(SparkError::InsufficientVaultFunds)?;
    let rent_min = Rent::get()?.minimum_balance(from.data_len());
    require!(new_from >= rent_min, SparkError::InsufficientVaultFunds);

    **from.try_borrow_mut_lamports()? = new_from;
    **to.try_borrow_mut_lamports()? = to
        .lamports()
        .checked_add(amount)
        .ok_or(SparkError::Overflow)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct InitTreasury<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + Treasury::INIT_SPACE,
        seeds = [b"treasury"],
        bump
    )]
    pub treasury: Account<'info, Treasury>,
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = treasury.bump,
        has_one = admin @ SparkError::Unauthorized
    )]
    pub treasury: Account<'info, Treasury>,
    pub admin: Signer<'info>,
}

#[derive(Accounts)]
pub struct WithdrawFees<'info> {
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = treasury.bump,
        has_one = admin @ SparkError::Unauthorized
    )]
    pub treasury: Account<'info, Treasury>,
    pub admin: Signer<'info>,
    /// CHECK: Arbitrary recipient wallet chosen by the authenticated Treasury admin.
    #[account(mut)]
    pub recipient: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct CreateCampaign<'info> {
    #[account(
        init,
        payer = creator,
        space = 8 + Campaign::INIT_SPACE,
        seeds = [b"campaign", creator.key().as_ref(), &id.to_le_bytes()],
        bump
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Donate<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(
        init_if_needed,
        payer = donor,
        space = 8 + Contribution::INIT_SPACE,
        seeds = [b"contribution", campaign.key().as_ref(), donor.key().as_ref()],
        bump
    )]
    pub contribution: Account<'info, Contribution>,
    #[account(mut)]
    pub donor: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump,
        has_one = creator @ SparkError::Unauthorized
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(
        mut,
        seeds = [b"treasury"],
        bump = treasury.bump
    )]
    pub treasury: Account<'info, Treasury>,
    #[account(mut)]
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct CreatorOnly<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump,
        has_one = creator @ SparkError::Unauthorized
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct BackerAction<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(
        mut,
        seeds = [b"contribution", campaign.key().as_ref(), donor.key().as_ref()],
        bump = contribution.bump,
        has_one = donor @ SparkError::Unauthorized,
        has_one = campaign @ SparkError::Unauthorized
    )]
    pub contribution: Account<'info, Contribution>,
    #[account(mut)]
    pub donor: Signer<'info>,
}

#[derive(Accounts)]
pub struct Refund<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(
        mut,
        seeds = [b"contribution", campaign.key().as_ref(), donor.key().as_ref()],
        bump = contribution.bump,
        has_one = donor @ SparkError::Unauthorized,
        has_one = campaign @ SparkError::Unauthorized,
        close = donor
    )]
    pub contribution: Account<'info, Contribution>,
    #[account(mut)]
    pub donor: Signer<'info>,
}

#[derive(Accounts)]
pub struct CloseCampaign<'info> {
    #[account(
        mut,
        seeds = [b"campaign", campaign.creator.as_ref(), &campaign.id.to_le_bytes()],
        bump = campaign.bump,
        has_one = creator @ SparkError::Unauthorized,
        close = creator
    )]
    pub campaign: Account<'info, Campaign>,
    #[account(mut)]
    pub creator: Signer<'info>,
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/// Singleton Protocol Treasury PDA (`seeds = [b"treasury"]`).
/// Accumulates success-only milestone fees and lets the Admin distribute SOL to any wallets.
#[account]
#[derive(InitSpace)]
pub struct Treasury {
    pub admin: Pubkey,
    pub fee_bps: u16,
    pub total_collected: u64,
    pub total_withdrawn: u64,
    pub available_fees: u64,
    pub payouts_count: u32,
    pub paused: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub creator: Pubkey,
    pub id: u64,
    #[max_len(64)]
    pub title: String,
    #[max_len(600)]
    pub description: String,
    #[max_len(200)]
    pub image_url: String,
    pub category: u8,
    pub goal: u64,
    pub raised: u64,
    pub withdrawn: u64,
    pub refunded: u64,
    pub donors_count: u32,
    pub refunded_donors: u32,
    pub updates_count: u32,
    pub created_at: i64,
    pub deadline: i64,
    pub cancelled: bool,
    pub frozen: bool,
    pub tranche1_bps: u16,
    pub tranche2_bps: u16,
    pub tranche3_bps: u16,
    pub current_milestone: u8,
    pub milestone_state: u8,
    pub review_window: i64,
    pub review_ends_at: i64,
    pub milestone_deadline: i64,
    pub approve_votes: u64,
    pub veto_votes: u64,
    #[max_len(280)]
    pub proof_summary: String,
    #[max_len(200)]
    pub proof_url: String,
    pub bump: u8,
}

impl Campaign {
    pub fn is_refundable(&self, now: i64) -> bool {
        self.cancelled || self.frozen || (now >= self.deadline && self.raised < self.goal)
    }
}

/// One receipt per (campaign, backer). Proof of contribution, voting weight & refund ticket.
#[account]
#[derive(InitSpace)]
pub struct Contribution {
    pub campaign: Pubkey,
    pub donor: Pubkey,
    pub amount: u64,
    pub donations_count: u32,
    pub first_at: i64,
    pub last_at: i64,
    pub last_voted_milestone: u8,
    pub bump: u8,
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

#[event]
pub struct TreasuryUpdated {
    pub treasury: Pubkey,
    pub admin: Pubkey,
    pub fee_bps: u16,
    pub paused: bool,
    pub timestamp: i64,
}

#[event]
pub struct FeeCollected {
    pub campaign: Pubkey,
    pub treasury: Pubkey,
    pub milestone: u8,
    pub gross_amount: u64,
    pub fee_amount: u64,
    pub creator_payout: u64,
    pub fee_bps: u16,
    pub timestamp: i64,
}

#[event]
pub struct FeeWithdrawn {
    pub treasury: Pubkey,
    pub admin: Pubkey,
    pub recipient: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct AdminTransferred {
    pub treasury: Pubkey,
    pub previous_admin: Pubkey,
    pub new_admin: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct CampaignCreated {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub goal: u64,
    pub deadline: i64,
    pub tranche1_bps: u16,
    pub tranche2_bps: u16,
    pub tranche3_bps: u16,
    pub timestamp: i64,
}

#[event]
pub struct DonationMade {
    pub campaign: Pubkey,
    pub donor: Pubkey,
    pub amount: u64,
    pub total_raised: u64,
    pub message: String,
    pub timestamp: i64,
}

#[event]
pub struct FundsWithdrawn {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub milestone: u8,
    pub amount: u64,
    pub fee: u64,
    pub timestamp: i64,
}

#[event]
pub struct MilestoneProofSubmitted {
    pub campaign: Pubkey,
    pub milestone: u8,
    pub summary: String,
    pub proof_url: String,
    pub review_ends_at: i64,
    pub timestamp: i64,
}

#[event]
pub struct MilestoneVoted {
    pub campaign: Pubkey,
    pub donor: Pubkey,
    pub milestone: u8,
    pub approve: bool,
    pub weight: u64,
    pub approve_votes: u64,
    pub veto_votes: u64,
    pub timestamp: i64,
}

#[event]
pub struct CampaignFrozen {
    pub campaign: Pubkey,
    pub milestone: u8,
    pub veto_votes: u64,
    pub raised: u64,
    pub timestamp: i64,
}

#[event]
pub struct CampaignCancelled {
    pub campaign: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct CampaignUpdatePosted {
    pub campaign: Pubkey,
    pub index: u32,
    pub content: String,
    pub timestamp: i64,
}

#[event]
pub struct RefundIssued {
    pub campaign: Pubkey,
    pub donor: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

#[error_code]
pub enum SparkError {
    #[msg("Title must be 1-64 bytes")]
    InvalidTitle,
    #[msg("Description must be at most 600 bytes")]
    DescriptionTooLong,
    #[msg("Image URL must be at most 200 bytes")]
    ImageUrlTooLong,
    #[msg("Unknown category")]
    InvalidCategory,
    #[msg("Goal must be at least 0.01 SOL")]
    GoalTooSmall,
    #[msg("Deadline must be between 1 minute and 90 days from now")]
    InvalidDeadline,
    #[msg("Donation must be at least 0.001 SOL")]
    DonationTooSmall,
    #[msg("Message must be at most 140 bytes")]
    MessageTooLong,
    #[msg("Campaign has been cancelled")]
    CampaignCancelled,
    #[msg("Campaign has been frozen by anti-fraud protection")]
    CampaignFrozen,
    #[msg("All campaign milestones are already completed")]
    CampaignCompleted,
    #[msg("Campaign has ended")]
    CampaignEnded,
    #[msg("Funding goal has not been reached")]
    GoalNotReached,
    #[msg("Nothing to withdraw")]
    NothingToWithdraw,
    #[msg("Funds were already withdrawn")]
    AlreadyWithdrawn,
    #[msg("Current milestone is not unlocked yet — submit Proof of Work first")]
    MilestoneNotUnlocked,
    #[msg("Proof summary must be 1-280 bytes")]
    InvalidProof,
    #[msg("Proof URL must be at most 200 bytes")]
    ProofUrlTooLong,
    #[msg("Action not valid for the current milestone stage")]
    InvalidMilestoneStage,
    #[msg("Proof of Work is already submitted for this milestone")]
    ProofAlreadySubmitted,
    #[msg("Milestone is not currently in review")]
    NotInReview,
    #[msg("You have already voted on this milestone")]
    AlreadyVoted,
    #[msg("Campaign cannot be frozen yet — milestone deadline has not passed")]
    CannotFreezeYet,
    #[msg("Refunds are not available for this campaign")]
    RefundNotAvailable,
    #[msg("Campaign cannot be closed yet")]
    CannotClose,
    #[msg("Update must be 1-500 bytes")]
    InvalidUpdate,
    #[msg("Only the authorized owner/admin can do this")]
    Unauthorized,
    #[msg("Vault has insufficient funds")]
    InsufficientVaultFunds,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Protocol fee cannot exceed 10% (1000 bps)")]
    FeeTooHigh,
    #[msg("Insufficient available fees in Treasury")]
    InsufficientTreasuryFees,
    #[msg("New admin address cannot be default pubkey")]
    InvalidAdmin,
}

// ---------------------------------------------------------------------------
// Unit Tests (Mathematical Analyzer, Protocol Fee & Proportional Refund Math)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_analyzer_invariants_across_all_categories_and_goals() {
        let goals = [
            10_000_000u64,       // 0.01 SOL
            1_000_000_000,       // 1 SOL
            10_000_000_000,      // 10 SOL
            50_000_000_000,      // 50 SOL
            250_000_000_000,     // 250 SOL
        ];
        let durations = [300i64, 3600, 86_400, 7 * 86_400, 30 * 86_400];

        for cat in 0..=MAX_CATEGORY {
            for &g in &goals {
                for &d in &durations {
                    let (t1, t2, t3, review) = analyze_tranches(cat, g, d);
                    assert_eq!(t1 + t2 + t3, BPS_DENOM, "tranches must sum to 100%");
                    assert!((1800..=3500).contains(&t1), "start tranche out of safe corridor: {t1}");
                    assert!(t2 == 3500 || t2 == 4000);
                    assert!(t3 >= 2500);
                    assert!(review == 120 || review == 300 || review == 600);
                }
            }
        }
    }

    #[test]
    fn test_larger_goals_reduce_start_tranche() {
        let (small_t1, _, _, _) = analyze_tranches(0, 500_000_000, 7 * 86_400);
        let (large_t1, _, _, _) = analyze_tranches(0, 100_000_000_000, 7 * 86_400);
        assert!(large_t1 < small_t1, "larger goals must cap start tranche tighter");
    }

    #[test]
    fn test_protocol_fee_math_and_pause() {
        // Default 2.5% on 1 SOL = 0.025 SOL fee, 0.975 SOL creator payout
        let (fee, payout) = compute_protocol_fee(1_000_000_000, DEFAULT_FEE_BPS, false).unwrap();
        assert_eq!(fee, 25_000_000);
        assert_eq!(payout, 975_000_000);
        assert_eq!(fee + payout, 1_000_000_000);

        // Max 10% cap
        let (max_fee, max_payout) = compute_protocol_fee(1_000_000_000, MAX_FEE_BPS, false).unwrap();
        assert_eq!(max_fee, 100_000_000);
        assert_eq!(max_payout, 900_000_000);

        // Paused treasury collects 0% fee
        let (paused_fee, paused_payout) = compute_protocol_fee(1_000_000_000, DEFAULT_FEE_BPS, true).unwrap();
        assert_eq!(paused_fee, 0);
        assert_eq!(paused_payout, 1_000_000_000);
    }

    #[test]
    fn test_proportional_antiscam_refund_math() {
        // Full 100% refund when nothing withdrawn
        let full = compute_refund_payout(600_000_000, 1_000_000_000, 0, 0).unwrap();
        assert_eq!(full, 600_000_000);

        // Frozen after 20% Tranche 1 withdrawn: 80% remains -> 60% backer gets 0.48 SOL, 40% backer gets 0.32 SOL
        let r1 = compute_refund_payout(600_000_000, 1_000_000_000, 200_000_000, 0).unwrap();
        let r2 = compute_refund_payout(400_000_000, 1_000_000_000, 200_000_000, r1).unwrap();
        assert_eq!(r1, 480_000_000);
        assert_eq!(r2, 320_000_000);
        assert_eq!(r1 + r2, 800_000_000);
    }
}
