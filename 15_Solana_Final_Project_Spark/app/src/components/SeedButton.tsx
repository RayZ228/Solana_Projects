import { useState } from 'react'
import { BN } from '@coral-xyz/anchor'
import { useWallet } from '@solana/wallet-adapter-react'
import { SystemProgram, Transaction } from '@solana/web3.js'
import { Sparkles } from 'lucide-react'
import { useSpark, useTx } from '../state/spark'
import { useI18n } from '../lib/i18n'
import { campaignPda, nowSec, toLamports } from '../lib/spark'

const DEMO_CAMPAIGNS = [
  {
    title: 'Cyberpunk Pixel Art Game',
    desc: 'A story-driven neon noir pixel art adventure. We need funding for original soundtracks, sound design, and to pay our pixel artists.',
    img: '',
    category: 3,
    goal: 12.0,
    duration: 86400 * 14,
  },
  {
    title: 'Open Source Solana UI Kit',
    desc: 'A fast, accessible UI component library for React and Solana dApps. Free and open-source for every builder.',
    img: '',
    category: 0,
    goal: 5.0,
    duration: 86400 * 15,
  },
]

export function SeedButton() {
  const { t } = useI18n()
  const { program, programDeployed } = useSpark()
  const { run } = useTx()
  const { publicKey, signTransaction } = useWallet()
  const [busy, setBusy] = useState(false)

  const seed = async () => {
    if (!publicKey || !signTransaction) return
    setBusy(true)

    await run(async () => {
      if (programDeployed === false) throw new Error('PROGRAM_NOT_DEPLOYED')

      const tx = new Transaction()
      const baseId = Date.now()
      const now = nowSec()

      for (let i = 0; i < DEMO_CAMPAIGNS.length; i++) {
        const c = DEMO_CAMPAIGNS[i]
        const id = new BN(baseId + i * 1000)
        const campaignAccount = campaignPda(publicKey, id)

        const ix = await program.methods
          .createCampaign(
            id,
            c.title,
            c.desc,
            c.img,
            c.category,
            toLamports(c.goal),
            new BN(now + c.duration),
          )
          .accountsPartial({
            campaign: campaignAccount,
            creator: publicKey,
            systemProgram: SystemProgram.programId,
          })
          .instruction()

        tx.add(ix)
      }

      const { blockhash, lastValidBlockHeight } = await program.provider.connection.getLatestBlockhash('confirmed')
      tx.feePayer = publicKey
      tx.recentBlockhash = blockhash

      const signed = await signTransaction(tx)
      const sig = await program.provider.connection.sendRawTransaction(signed.serialize())
      await program.provider.connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed')
      return sig
    }, t('seed.ok'))

    setBusy(false)
  }

  if (!publicKey) return null

  return (
    <button type="button" className="btn btn--ghost" onClick={seed} disabled={busy} title={t('seed.btn')}>
      <Sparkles size={16} />
      {busy ? t('seed.busy') : t('seed.btn')}
    </button>
  )
}
