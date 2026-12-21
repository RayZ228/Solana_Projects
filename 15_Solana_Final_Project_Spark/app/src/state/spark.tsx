import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnchorError, AnchorProvider, EventParser, Program, type Wallet } from '@coral-xyz/anchor'
import { useAnchorWallet, useConnection } from '@solana/wallet-adapter-react'
import { Keypair, PublicKey, type Connection, type Transaction, type VersionedTransaction } from '@solana/web3.js'
import {
  IDL,
  PROGRAM_ID,
  explorerUrl,
  toCampaign,
  toContribution,
  toTreasury,
  treasuryPda,
  type Campaign,
  type Contribution,
  type RawAccount,
  type Treasury,
} from '../lib/spark'
import { hasKey, useI18n } from '../lib/i18n'
import { useToast } from './toast'

// Read-only wallet so the app can query the chain before a wallet is connected.
const READONLY_WALLET: Wallet = {
  publicKey: Keypair.generate().publicKey,
  signTransaction: async <T extends Transaction | VersionedTransaction>(): Promise<T> => {
    throw new Error('Wallet not connected')
  },
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(): Promise<T[]> => {
    throw new Error('Wallet not connected')
  },
} as unknown as Wallet

type Ctx = {
  program: Program
  readProgram: Program
  connected: boolean
  programDeployed: boolean | null
  treasury: Treasury | null
  campaigns: Campaign[]
  contributions: Contribution[]
  loading: boolean
  error: string | null
  version: number
  refresh: () => Promise<void>
}

const SparkContext = createContext<Ctx | null>(null)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const accounts = (p: Program) => p.account as any

export function SparkProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection()
  const anchorWallet = useAnchorWallet()

  const readProgram = useMemo(() => {
    const provider = new AnchorProvider(connection, READONLY_WALLET, {
      commitment: 'confirmed',
      preflightCommitment: 'confirmed',
    })
    return new Program(IDL, provider)
  }, [connection])

  const program = useMemo(() => {
    if (!anchorWallet) return readProgram
    const provider = new AnchorProvider(connection, anchorWallet as Wallet, {
      commitment: 'confirmed',
      preflightCommitment: 'confirmed',
    })
    return new Program(IDL, provider)
  }, [connection, anchorWallet, readProgram])

  const [programDeployed, setProgramDeployed] = useState<boolean | null>(null)
  const [treasury, setTreasury] = useState<Treasury | null>(null)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const deployedRef = useRef(false)

  const fetchAllAccounts = useCallback(async () => {
    const tAddr = treasuryPda()
    const cs = await accounts(readProgram).campaign.all()
    const ks = await accounts(readProgram).contribution.all()
    const tRaw = await accounts(readProgram).treasury.fetchNullable(tAddr).catch(() => null)
    setCampaigns(cs.map((x: { publicKey: PublicKey; account: RawAccount }) => toCampaign(x.publicKey, x.account)))
    setContributions(ks.map((x: { publicKey: PublicKey; account: RawAccount }) => toContribution(x.publicKey, x.account)))
    setTreasury(tRaw ? toTreasury(tAddr, tRaw) : null)
  }, [readProgram])

  const refresh = useCallback(async () => {
    try {
      if (!deployedRef.current) {
        const info = await connection.getAccountInfo(PROGRAM_ID, 'confirmed')
        if (!info?.executable) {
          setProgramDeployed(false)
          setTreasury(null)
          setCampaigns([])
          setContributions([])
          setError(null)
          return
        }
        deployedRef.current = true
        setProgramDeployed(true)
      }
      await fetchAllAccounts()
      setError(null)
    } catch (e) {
      console.error(e)
      const msg = e instanceof Error ? e.message : String(e)
      if (/429|rate limit/i.test(msg)) {
        setTimeout(() => {
          fetchAllAccounts()
            .then(() => setError(null))
            .catch(() => setError(msg))
        }, 2000)
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
      setVersion((v) => v + 1)
    }
  }, [connection, fetchAllAccounts])

  // Initial load + slow polling as a safety net (onLogs handles real-time updates).
  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 90_000)
    return () => clearInterval(id)
  }, [refresh])

  // Real-time: any transaction touching the program triggers a (debounced) refresh.
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const sub = connection.onLogs(
      PROGRAM_ID,
      () => {
        if (debounce.current) clearTimeout(debounce.current)
        debounce.current = setTimeout(refresh, 1200)
      },
      'confirmed',
    )
    return () => {
      if (debounce.current) {
        clearTimeout(debounce.current)
        debounce.current = null
      }
      connection.removeOnLogsListener(sub).catch(() => {})
    }
  }, [connection, refresh])

  const value = useMemo(
    () => ({
      program,
      readProgram,
      connected: !!anchorWallet,
      programDeployed,
      treasury,
      campaigns,
      contributions,
      loading,
      error,
      version,
      refresh,
    }),
    [program, readProgram, anchorWallet, programDeployed, treasury, campaigns, contributions, loading, error, version, refresh],
  )
  return <SparkContext.Provider value={value}>{children}</SparkContext.Provider>
}

export function useSpark() {
  const ctx = useContext(SparkContext)
  if (!ctx) throw new Error('useSpark must be used inside SparkProvider')
  return ctx
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------
export function useTx() {
  const { t } = useI18n()
  const toast = useToast()
  const { refresh } = useSpark()

  const describe = useCallback(
    (e: unknown): string => {
      let anchorErr: AnchorError | null = e instanceof AnchorError ? e : null
      const logs: string[] | undefined = (e as { logs?: string[] })?.logs
      if (!anchorErr && logs) anchorErr = AnchorError.parse(logs)
      if (anchorErr) {
        const key = `err.${anchorErr.error.errorCode.code}`
        return hasKey(key) ? t(key) : anchorErr.error.errorMessage
      }
      const msg = e instanceof Error ? e.message : String(e)
      const full = msg + ' ' + (logs ?? []).join(' ')
      if (/PROGRAM_NOT_DEPLOYED|program.*does not exist|ProgramAccountNotFound|Unsupported program id/i.test(full))
        return t('err.programNotDeployed')
      if (/reject|denied|cancel/i.test(msg)) return t('err.rejected')
      if (/insufficient (lamports|funds)|no record of a prior credit|0x1\b/i.test(full))
        return t('err.noFunds')
      return msg.length > 160 ? msg.slice(0, 160) + '…' : msg
    },
    [t],
  )

  const run = useCallback(
    async (send: () => Promise<string>, successTitle: string): Promise<string | null> => {
      const id = toast.push({ type: 'pending', title: t('tx.confirm') })
      try {
        const sig = await send()
        toast.update(id, { type: 'success', title: successTitle, description: t('tx.success'), link: explorerUrl('tx', sig) })
        setTimeout(refresh, 400)
        return sig
      } catch (e) {
        console.error(e)
        toast.update(id, { type: 'error', title: t('err.generic'), description: describe(e) })
        return null
      }
    },
    [toast, t, refresh, describe],
  )

  return { run, describe }
}

// ---------------------------------------------------------------------------
// Activity feed — decoded from Anchor events in transaction logs
// ---------------------------------------------------------------------------
export type ActivityKind =
  | 'donation'
  | 'withdraw'
  | 'refund'
  | 'created'
  | 'cancelled'
  | 'update'
  | 'proof'
  | 'vote'
  | 'frozen'
  | 'feeCollected'
  | 'feeWithdrawn'
  | 'treasuryUpdated'
  | 'adminTransferred'

export type Activity = {
  id: string
  kind: ActivityKind
  signature: string
  time: number
  campaign: string
  actor?: string
  recipient?: string
  amount?: number
  feeBps?: number
  message?: string
  proofUrl?: string
  milestone?: number
  approve?: boolean
  index?: number
}

const KIND: Record<string, ActivityKind> = {
  donationmade: 'donation',
  fundswithdrawn: 'withdraw',
  refundissued: 'refund',
  campaigncreated: 'created',
  campaigncancelled: 'cancelled',
  campaignupdateposted: 'update',
  milestoneproofsubmitted: 'proof',
  milestonevoted: 'vote',
  campaignfrozen: 'frozen',
  feecollected: 'feeCollected',
  feewithdrawn: 'feeWithdrawn',
  treasuryupdated: 'treasuryUpdated',
  admintransferred: 'adminTransferred',
}

async function fetchActivity(connection: Connection, program: Program, address: PublicKey, limit: number) {
  const sigs = (await connection.getSignaturesForAddress(address, { limit }, 'confirmed')).filter((s) => !s.err)
  const parser = new EventParser(program.programId, program.coder)
  const out: Activity[] = []
  // Gentle chunks of 2 keep us well under public Devnet RPC rate limits.
  for (let i = 0; i < sigs.length; i += 2) {
    const chunk = sigs.slice(i, i + 2)
    const txs = await Promise.all(
      chunk.map((s) =>
        connection.getTransaction(s.signature, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }).catch(() => null),
      ),
    )
    if (i + 2 < sigs.length) await new Promise((r) => setTimeout(r, 250))
    txs.forEach((tx, j) => {
      const logs = tx?.meta?.logMessages
      if (!logs) return
      try {
        let n = 0
        for (const ev of parser.parseLogs(logs)) {
          const kind = KIND[ev.name.toLowerCase()]
          if (!kind) continue
          const d = ev.data as Record<string, unknown>
          const pk = (k: string) => (d[k] instanceof PublicKey ? (d[k] as PublicKey).toBase58() : undefined)
          const bn = (k: string) => (d[k] != null ? Number((d[k] as { toString(): string }).toString()) : undefined)
          out.push({
            id: `${chunk[j].signature}:${n++}`,
            kind,
            signature: chunk[j].signature,
            time: bn('timestamp') ?? tx?.blockTime ?? 0,
            campaign: pk('campaign') ?? '',
            actor: pk('donor') ?? pk('creator') ?? pk('admin') ?? pk('previous_admin') ?? pk('previousAdmin'),
            recipient: pk('recipient') ?? pk('new_admin') ?? pk('newAdmin'),
            amount: bn('fee_amount') ?? bn('feeAmount') ?? bn('amount') ?? bn('weight'),
            feeBps: d.fee_bps != null ? Number(d.fee_bps) : d.feeBps != null ? Number(d.feeBps) : undefined,
            message: (d.message as string) || (d.content as string) || (d.summary as string) || undefined,
            proofUrl: (d.proofUrl as string) || (d.proof_url as string) || undefined,
            milestone: d.milestone != null ? Number(d.milestone) : undefined,
            approve: typeof d.approve === 'boolean' ? d.approve : undefined,
            index: d.index != null ? Number(d.index) : undefined,
          })
        }
      } catch (e) {
        console.warn('event parse failed', e)
      }
    })
  }
  return out.sort((a, b) => b.time - a.time)
}

export function useActivity(address: PublicKey | null, limit = 25) {
  const { connection } = useConnection()
  const { readProgram, programDeployed, version } = useSpark()
  const [items, setItems] = useState<Activity[]>([])
  const [loading, setLoading] = useState(true)
  const key = address?.toBase58()

  useEffect(() => {
    if (!key || programDeployed === false) {
      setItems([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchActivity(connection, readProgram, new PublicKey(key), limit)
      .then((r) => !cancelled && setItems(r))
      .catch((e) => console.warn('activity fetch failed', e))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // `version` bumps whenever on-chain data changes.
  }, [connection, readProgram, programDeployed, key, limit, version])

  return { items, loading }
}
