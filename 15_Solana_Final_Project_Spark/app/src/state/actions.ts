import { useCallback } from 'react'
import { BN } from '@coral-xyz/anchor'
import { useWallet } from '@solana/wallet-adapter-react'
import { SystemProgram, type PublicKey } from '@solana/web3.js'
import { campaignPda, contributionPda, fmtSol, type Campaign } from '../lib/spark'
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

/** All program instructions, wrapped with toasts + automatic data refresh. */
export function useSparkActions() {
  const { program, programDeployed } = useSpark()
  const { publicKey } = useWallet()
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

  const creatorIx = useCallback(
    (method: 'withdraw' | 'cancelCampaign' | 'closeCampaign', c: Campaign, title: string) => {
      const creator = need()
      return run(() => program.methods[method]().accountsPartial({ campaign: c.address, creator }).rpc(), title)
    },
    [need, program, run],
  )

  const withdraw = useCallback((c: Campaign) => creatorIx('withdraw', c, t('tx.withdraw')), [creatorIx, t])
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
  }
}
