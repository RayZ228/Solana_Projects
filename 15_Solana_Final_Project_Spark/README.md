# Spark — Anti-Scam Milestone Crowdfunding & Protocol Treasury on Solana

> **Final Project (Capstone MVP)** — Web3 / Solana + Quantitative Risk Scoring  
> 🌐 **Live dApp (Vercel Production):** https://spark-crowdfund.vercel.app  
> ⛓️ **Solana Devnet Program ID:** [`DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F`](https://explorer.solana.com/address/DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F?cluster=devnet)  
> 🏛️ **Protocol Treasury Admin Panel:** https://spark-crowdfund.vercel.app/admin

---

## 1. Problem & Solution

Traditional Web2 and naive Web3 crowdfunding suffers from two critical failure modes:
1. **Upfront Rug-Pull Risk:** once a funding goal is met, founders receive 100% of funds immediately with zero on-chain accountability.
2. **High Platform Extraction:** Web2 platforms charge 5%–8% upfront/processing fees regardless of whether milestones are actually delivered.

**Spark** solves both on **Solana (Anchor)** through three integrated mechanisms:
- **Deterministic Mathematical Anti-Scam Analyzer:** computes a safe 3-tranche payout schedule (**Start 18–35% / MVP 35–40% / Final 25–42%**) and an **Anti-Scam Trust Score (0–100)** from project category startup cost, funding goal size, and campaign duration.
- **Proof-of-Work Milestone Escrow & Stake-Weighted Governance:** founders receive only Tranche 1 upon hitting the goal; Tranches 2 and 3 remain locked in the Campaign PDA until Proof of Work is published and verified by backers (stake-weighted by deposited SOL). If **>50% SOL flags scam (Veto)** or the founder ghosts past `milestone_deadline`, the escrow freezes automatically and backers reclaim a **proportional refund of all unspent SOL**.
- **On-Chain Protocol Treasury PDA (Success-Only Monetization):** collects a **2.5% success-only protocol fee** (hard-capped on-chain at 10%, configurable by Admin, **0% on failed or scam-frozen refunds**) into a singleton `Treasury` PDA, with **atomic multi-wallet distribution** from the `/admin` dashboard.

---

## 2. Accounts & PDA Architecture

Every lamport in Spark is held inside **Program Derived Addresses (PDAs)** owned exclusively by the Spark program (`DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F`). No human wallet holds a private key for any escrow account.

```mermaid
flowchart TD
    Founder["Founder Wallet (Signer)"] -->|create_campaign / submit_proof / withdraw| CampaignPDA["Campaign PDA\nseeds: ['campaign', creator, id_le]"]
    Backer["Backer Wallet (Signer)"] -->|donate via CPI SystemProgram::transfer| CampaignPDA
    Backer -->|vote_milestone / freeze_campaign / refund| ContributionPDA["Contribution PDA\nseeds: ['contribution', campaign, donor]"]
    ContributionPDA -->|links weight & anti-double-vote| CampaignPDA
    CampaignPDA -->|net milestone payout (97.5%)| Founder
    CampaignPDA -->|success-only protocol fee (2.5%)| TreasuryPDA["Treasury PDA (Singleton)\nseeds: ['treasury']"]
    Admin["Treasury Admin Wallet (Signer)"] -->|update_treasury / withdraw_fees| TreasuryPDA
    TreasuryPDA -->|atomic multi-wallet split payout| Recipients["Ops / Marketing / Reserve Wallets"]
```

| Account | Owner | PDA Seeds | Purpose |
|---|---|---|---|
| **Treasury PDA** | Spark Program | `["treasury"]` | Singleton protocol vault: stores `admin`, `fee_bps` (default 250 = 2.5%, max 1000 = 10%), `paused`, `total_collected`, `available_fees`, `total_withdrawn`. |
| **Campaign PDA** | Spark Program | `["campaign", creator_pubkey, id_u64_le]` | Holds campaign metadata, escrowed SOL, analyzer tranche split (`tranche1/2/3_bps`), milestone state machine, Proof of Work (`proof_summary`, `proof_url`), and vote tallies (`approve_votes`, `veto_votes`). |
| **Contribution PDA** | Spark Program | `["contribution", campaign_pubkey, donor_pubkey]` | Per-backer receipt: stores deposited `amount` (used as stake-weighted voting power & refund claim), `donations_count`, and `last_voted_milestone` (prevents double voting). Closed (`close = donor`) on refund to return rent. |
| **System Program** | Native Solana | `11111111111111111111111111111111` | Invoked via CPI during `donate`, `create_campaign`, and `init_treasury` to allocate PDAs and transfer lamports from user wallets. |

---

## 3. Cross-Program Invocations (CPI) & Lamport Movement

- **Incoming SOL (`donate`):** Spark executes a CPI to Solana's native `SystemProgram::transfer` (`system_program::transfer(CpiContext::new(...), amount)`), forwarding the `donor`'s signature to move SOL into the `Campaign` PDA. This CPI is visible as an **Inner Instruction** in Solana Explorer.
- **Outgoing SOL (`withdraw`, `refund`, `withdraw_fees`):** Because `Campaign` and `Treasury` PDAs are owned by the Spark program (not the System Program), Spark mutates their lamport balances directly via `move_lamports()` while strictly enforcing `new_balance >= Rent::get()?.minimum_balance(data_len)`. Neither the founder nor the admin can ever bypass smart-contract state rules or drain rent-exempt lamports.

---

## 4. Quantitative / Mathematical Anti-Scam Model

Both on-chain (`analyze_tranches()` in `programs/spark/src/lib.rs`) and client-side (`app/src/lib/analyzer.ts`) execute the exact same deterministic model:

1. **Start Tranche Formula ($T_1$, in basis points, `10_000 = 100%`):**
   $$T_1 = \operatorname{clamp}\big(\text{Base}(\text{category}) + \Delta_{\text{goal}}(\text{goal}) + \Delta_{\text{dur}}(\text{duration}),\; 1800,\; 3500\big)$$
   - **Category Startup Base:** Games `32%`, Tech `30%`, Environment `28%`, Art/Music/Charity `25%`, Education `22%`, Community `20%`.
   - **Anti-Scam Goal Risk Cap ($\Delta_{\text{goal}}$):** `0%` ($\le 1$ SOL), `-2%` ($\le 10$ SOL), `-5%` ($\le 50$ SOL), `-8%` ($> 50$ SOL) — larger raises lock a higher fraction behind verified Proof of Work.
   - **Duration Adjustment ($\Delta_{\text{dur}}$):** `+2%` ($\le 1$ day sprint), `0%`, `-2%` ($\ge 14$ days).
2. **Subsequent Tranches:** $T_2 = 35\%$ (if $T_1 \ge 28\%$) else $40\%$; $T_3 = 100\% - T_1 - T_2$.
3. **Anti-Scam Trust Score ($0\text{–}100$):** weighted linear risk score combining escrow lock ratio $(100\% - T_1)$, description completeness (UTF-8 byte density), goal scale penalty, and review window duration.
4. **Proportional Refund Formula (when frozen after partial payout):**
   $$\text{Refund}_i = \min\!\left(\left\lfloor \frac{\text{Contribution}_i \times (\text{Raised} - \text{Withdrawn})}{\text{Raised}} \right\rfloor,\; \text{VaultLeft}\right)$$

---

## 5. Security Analysis & Vulnerability Mitigations (РО4)

| Solana Vulnerability Class | Attack Vector | Mitigation Implemented in Spark (`lib.rs`) |
|---|---|---|
| **Missing Signer / Owner Check** | Attacker calls `withdraw`, `cancel_campaign`, `update_treasury`, or `withdraw_fees` on another user's PDA. | Every privileged account enforces Anchor `Signer<'info>` + `has_one = creator/admin @ SparkError::Unauthorized`. |
| **PDA Spoofing / Account Substitution** | Attacker passes a fake account instead of the canonical `Campaign`, `Contribution`, or `Treasury` PDA. | Strict canonical `seeds = [...]` and `bump = account.bump` constraints on every single instruction. |
| **Integer Overflow / Precision Loss** | Overflowing lamport sums or rounding errors during bps multiplication. | All arithmetic uses `checked_add` / `checked_sub` / `checked_mul` and `u128` intermediates before dividing by `10_000`. |
| **Double Voting / Sybil Split** | Backer votes multiple times on the same milestone to force approval or scam-freeze. | Votes are weighted strictly by deposited SOL (`contribution.amount`), and `contribution.last_voted_milestone < campaign.current_milestone` blocks repeat voting. |
| **Admin Fee Rug-Pull** | Compromised admin raises protocol fee to 99% to steal founder tranches. | Hard on-chain ceiling `MAX_FEE_BPS = 1000` (10% max) enforced in `init_treasury` and `update_treasury`. |
| **Rent Drain / Dust Lock** | Withdrawing lamports below rent exemption or leaving 1-lamport rounding dust blocking `close_campaign`. | `move_lamports` enforces `new_from >= Rent::minimum_balance(data_len)`; `close_campaign` tracks `refunded_donors == donors_count`. |
| **Founder Abandonment (Ghosting)** | Founder withdraws Tranche 1 and never submits Proof of Work for Tranche 2. | `milestone_deadline` arms automatically on withdrawal; any backer can trigger `freeze_campaign` once overdue to unlock proportional refunds. |

---

## 6. Live Devnet Addresses & On-Chain Showcase

- **Program ID (sBPFv3):** [`DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F`](https://explorer.solana.com/address/DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F?cluster=devnet)
- **Protocol Treasury PDA (`seeds = ["treasury"]`):** [`8yDxNJojiCzhGWAUTbLgYJYGBT9UcS5ivF3m3aq5pXtU`](https://explorer.solana.com/address/8yDxNJojiCzhGWAUTbLgYJYGBT9UcS5ivF3m3aq5pXtU?cluster=devnet) *(2.5% success-only fee, live on-chain balance & Audit Log at `/admin`)*
- **Upgrade TX (sBPFv3):** [`Tw2CbrTc…nDbLrC`](https://explorer.solana.com/tx/Tw2CbrTc77UbUiNHfgMafS16FPLjoXV6CRWqKLUdGwaPkXGz1JjdNETh7MDuvJbip31YsHK15GbWd3mD1nDbLrC?cluster=devnet)
- **Live Showcase Campaigns (Devnet):**
  - **SolarMesh: Off-Grid Wi-Fi Nodes** *(Funded · Tranche 2 Proof In Review)* — [App](https://spark-crowdfund.vercel.app/campaign/D8ei2sEWUnpMNTAvsusJ1Hir1hfmgk9bikAnZG4HRcue) · [Explorer](https://explorer.solana.com/address/D8ei2sEWUnpMNTAvsusJ1Hir1hfmgk9bikAnZG4HRcue?cluster=devnet)
  - **Neon Ronin: Cyberpunk Pixel RPG** *(Live 65%)* — [App](https://spark-crowdfund.vercel.app/campaign/A7rUoAw8Qaa2zANZGqujf9VJ8aUrEw3PaTW4vDukMvW7) · [Explorer](https://explorer.solana.com/address/A7rUoAw8Qaa2zANZGqujf9VJ8aUrEw3PaTW4vDukMvW7?cluster=devnet)
  - **CleanStep: Microplastic River Trap** *(Live 40%)* — [App](https://spark-crowdfund.vercel.app/campaign/6ZrDnEFJs4dEPHjttGY6R1JBHTzCGKbjcGqtCVAFeb74) · [Explorer](https://explorer.solana.com/address/6ZrDnEFJs4dEPHjttGY6R1JBHTzCGKbjcGqtCVAFeb74?cluster=devnet)
  - **Solana EduLab: Free Rust Bootcamp** *(Completed 3/3 Tranches Verified)* — [App](https://spark-crowdfund.vercel.app/campaign/D8u2D4ScG48q7XbWYewKF3178s28i4M3nVfn4LWCoQvY) · [Explorer](https://explorer.solana.com/address/D8u2D4ScG48q7XbWYewKF3178s28i4M3nVfn4LWCoQvY?cluster=devnet)
  - **HyperYield AI Bot (Anti-Scam Demo)** *(Frozen by >50% Scam Veto — 80% Escrow Protected)* — [App](https://spark-crowdfund.vercel.app/campaign/9iM7gTrFdM7fyiAaYAzwfvAzKyoSmpwjiosMeRQ9XnWd) · [Explorer](https://explorer.solana.com/address/9iM7gTrFdM7fyiAaYAzwfvAzKyoSmpwjiosMeRQ9XnWd?cluster=devnet)

---

## 7. Project Structure

```text
spark-crowdfund/
├── Anchor.toml                  # Anchor cluster & test config
├── Cargo.toml                   # Rust workspace config
├── build.ps1                    # Windows SBF build & Devnet deploy script
├── run.bat / start-ui.ps1       # One-click local frontend launchers
├── DEMO_DAY.md                  # 5-7 min Demo Day pitch script & Q&A prep
├── programs/spark/src/lib.rs    # Anchor smart contract + Rust unit tests
├── scripts/
│   ├── gen-idl.js               # Anchor 0.30 IDL generator
│   └── e2e.ts                   # End-to-end & security test suite (Devnet)
└── app/                         # React 19 + TypeScript + Vite frontend
    ├── vercel.json              # SPA rewrites for Vercel production
    └── src/
        ├── App.tsx              # Layout, Nav, Wallet SOL balance & routing
        ├── lib/analyzer.ts      # Mathematical Anti-Scam Analyzer
        ├── lib/spark.ts         # PDAs, view models & lifecycle rules
        ├── lib/i18n.tsx         # Full EN / RU localization
        ├── state/               # Anchor provider, RPC sync & atomic actions
        └── pages/               # Explore, CreateCampaign, CampaignDetails, Dashboard, Admin
```

---

## 8. Running & Testing Locally

### Frontend (Web dApp)
```powershell
cd app
npm install
npm run dev
```
Open `http://localhost:5173` and switch Phantom / Solflare to **Solana Devnet**.

### Smart Contract Unit Tests (Rust)
```powershell
cargo test --manifest-path programs/spark/Cargo.toml --lib
```
Verifies mathematical analyzer invariants across all 8 categories × 5 goal tiers × 5 durations, protocol fee math & pause toggle, and proportional anti-scam refund math.

### End-to-End & Security Tests (Devnet)
```powershell
npx tsx scripts/e2e.ts
```
Tests Treasury initialization, `FeeTooHigh` (>10%) rejection, full 3-tranche milestone flow with 2.5% fee routing, `MilestoneNotUnlocked` & double-vote guards, Anti-Scam Veto freeze + proportional 0%-fee refund, and atomic multi-wallet fee distribution.

### Build & Deploy Smart Contract (Windows)
```powershell
.\build.ps1          # Compile spark.so + regenerate IDL
.\build.ps1 deploy   # Compile + deploy to Solana Devnet
```
