import { useCallback } from 'react'
import { BN } from '@coral-xyz/anchor'
import { useWallet } from '@solana/wallet-adapter-react'
import { SystemProgram, Transaction, type PublicKey } from '@solana/web3.js'
import { campaignPda, contributionPda, fmtSol, treasuryPda, type Campaign } from '../lib/spark'
import { useI18n } from '../lib/i18n'
import { useSpark, useTx } from './spark'

export type NewCampaign = {
  title: string
  description: string
  imageUrl: string
  category: number
  goal: BN
  deadline: number
}

export type PayoutTarget = {
  recipient: PublicKey
  lamports: BN
}

/** All program instructions, wrapped with toasts + automatic data refresh. */
export function useSparkActions() {
  const { program, programDeployed } = useSpark()
  const { publicKey, signTransaction } = useWallet()
  const { run } = useTx()
  const { t } = useI18n()

  const need = useCallback(() => {
    if (!publicKey) throw new Error('Wallet not connected')
    if (programDeployed === false) throw new Error('PROGRAM_NOT_DEPLOYED')
    return publicKey
  }, [publicKey, programDeployed])

  const createCampaign = useCallback(
    async (c: NewCampaign): Promise<PublicKey | null> => {
      const creator = need()
      const id = new BN(Date.now())
      const campaign = campaignPda(creator, id)
      const sig = await run(
        () =>
          program.methods
            .createCampaign(id, c.title.trim(), c.description.trim(), c.imageUrl.trim(), c.category, c.goal, new BN(c.deadline))
            .accountsPartial({ campaign, creator, systemProgram: SystemProgram.programId })
            .rpc(),
        t('create.success'),
      )
      return sig ? campaign : null
    },
    [need, program, run, t],
  )

  const donate = useCallback(
    (c: Campaign, lamports: BN, message: string) => {
      const donor = need()
      return run(
        () =>
          program.methods
            .donate(lamports, message.trim())
            .accountsPartial({
              campaign: c.address,
              contribution: contributionPda(c.address, donor),
              donor,
              systemProgram: SystemProgram.programId,
            })
            .rpc(),
        t('tx.donate', { amount: fmtSol(lamports.toNumber()) }),
      )
    },
    [need, program, run, t],
  )

  const withdraw = useCallback(
    (c: Campaign) => {
      const creator = need()
      return run(
        () =>
          program.methods
            .withdraw()
            .accountsPartial({ campaign: c.address, treasury: treasuryPda(), creator })
            .rpc(),
        t('tx.withdraw'),
      )
    },
    [need, program, run, t],
  )

  const creatorIx = useCallback(
    (method: 'cancelCampaign' | 'closeCampaign', c: Campaign, title: string) => {
      const creator = need()
      return run(() => program.methods[method]().accountsPartial({ campaign: c.address, creator }).rpc(), title)
    },
    [need, program, run],
  )

  const cancel = useCallback((c: Campaign) => creatorIx('cancelCampaign', c, t('tx.cancel')), [creatorIx, t])
  const close = useCallback((c: Campaign) => creatorIx('closeCampaign', c, t('tx.close')), [creatorIx, t])

  const submitMilestoneProof = useCallback(
    (c: Campaign, summary: string, proofUrl: string) => {
      const creator = need()
      return run(
        () =>
          program.methods
            .submitMilestoneProof(summary.trim(), proofUrl.trim())
            .accountsPartial({ campaign: c.address, creator })
            .rpc(),
        t('tx.proofSubmitted'),
      )
    },
    [need, program, run, t],
  )

  const voteMilestone = useCallback(
    (c: Campaign, approve: boolean) => {
      const donor = need()
      return run(
        () =>
          program.methods
            .voteMilestone(approve)
            .accountsPartial({ campaign: c.address, contribution: contributionPda(c.address, donor), donor })
            .rpc(),
        approve ? t('tx.votedApprove') : t('tx.votedVeto'),
      )
    },
    [need, program, run, t],
  )

  const freezeCampaign = useCallback(
    (c: Campaign) => {
      const donor = need()
      return run(
        () =>
          program.methods
            .freezeCampaign()
            .accountsPartial({ campaign: c.address, contribution: contributionPda(c.address, donor), donor })
            .rpc(),
        t('tx.frozen'),
      )
    },
    [need, program, run, t],
  )

  const postUpdate = useCallback(
    (c: Campaign, content: string) => {
      const creator = need()
      return run(
        () => program.methods.postUpdate(content.trim()).accountsPartial({ campaign: c.address, creator }).rpc(),
        t('tx.update'),
      )
    },
    [need, program, run, t],
  )

  const refund = useCallback(
    (c: Campaign) => {
      const donor = need()
      return run(
        () =>
          program.methods
            .refund()
            .accountsPartial({ campaign: c.address, contribution: contributionPda(c.address, donor), donor })
            .rpc(),
        t('tx.refund'),
      )
    },
    [need, program, run, t],
  )

  // -------------------------------------------------------------------------
  // Treasury / Admin Actions
  // -------------------------------------------------------------------------
  const initTreasury = useCallback(
    (feeBps: number) => {
      const admin = need()
      return run(
        () =>
          program.methods
            .initTreasury(feeBps)
            .accountsPartial({ treasury: treasuryPda(), admin, systemProgram: SystemProgram.programId })
            .rpc(),
        t('tx.treasuryInit'),
      )
    },
    [need, program, run, t],
  )

  const updateTreasury = useCallback(
    (feeBps: number, paused: boolean) => {
      const admin = need()
      return run(
        () => program.methods.updateTreasury(feeBps, paused).accountsPartial({ treasury: treasuryPda(), admin }).rpc(),
        t('tx.treasuryUpdated'),
      )
    },
    [need, program, run, t],
  )

  const distributeFees = useCallback(
    (targets: PayoutTarget[]) => {
      const admin = need()
      if (!signTransaction) throw new Error('Wallet does not support signing')
      const valid = targets.filter((x) => x.lamports.gtn(0))
      if (valid.length === 0) throw new Error('Nothing to withdraw')
      const total = valid.reduce((s, x) => s + x.lamports.toNumber(), 0)

      return run(async () => {
        const treasury = treasuryPda()
        if (valid.length === 1) {
          return await program.methods
            .withdrawFees(valid[0].lamports)
            .accountsPartial({ treasury, admin, recipient: valid[0].recipient })
            .rpc()
        }
        // Atomic multi-wallet split distribution in 1 single Solana transaction!
        const tx = new Transaction()
        for (const item of valid) {
          const ix = await program.methods
            .withdrawFees(item.lamports)
            .accountsPartial({ treasury, admin, recipient: item.recipient })
            .instruction()
          tx.add(ix)
        }
        const { blockhash, lastValidBlockHeight } = await program.provider.connection.getLatestBlockhash('confirmed')
        tx.feePayer = admin
        tx.recentBlockhash = blockhash
        const signed = await signTransaction(tx)
        const sig = await program.provider.connection.sendRawTransaction(signed.serialize())
        await program.provider.connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed')
        return sig
      }, t('tx.feesDistributed', { amount: fmtSol(total), n: valid.length }))
    },
    [need, program, run, signTransaction, t],
  )

  const transferAdmin = useCallback(
    (newAdmin: PublicKey) => {
      const admin = need()
      return run(
        () => program.methods.transferAdmin(newAdmin).accountsPartial({ treasury: treasuryPda(), admin }).rpc(),
        t('tx.adminTransferred'),
      )
    },
    [need, program, run, t],
  )

  return {
    createCampaign,
    donate,
    withdraw,
    submitMilestoneProof,
    voteMilestone,
    freezeCampaign,
    cancel,
    close,
    postUpdate,
    refund,
    initTreasury,
    updateTreasury,
    distributeFees,
    transferAdmin,
  }
}
