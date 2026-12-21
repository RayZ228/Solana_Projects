import { BN, type Idl } from '@coral-xyz/anchor'
import { LAMPORTS_PER_SOL, PublicKey, clusterApiUrl } from '@solana/web3.js'
import { Cpu, Gamepad2, GraduationCap, HeartHandshake, Leaf, Music, Palette, Users, type LucideIcon } from 'lucide-react'
import idlJson from '../idl/spark.json'

export const IDL = idlJson as Idl
export const PROGRAM_ID = new PublicKey(idlJson.address)
export const RPC_URL: string = import.meta.env.VITE_RPC_URL || clusterApiUrl('devnet')

export const LIMITS = {
  title: 64,
  description: 600,
  imageUrl: 200,
  message: 140,
  update: 500,
  proofSummary: 280,
  proofUrl: 200,
} as const

export const MIN_GOAL_SOL = 0.01
export const MIN_DONATION_SOL = 0.001
export const BPS_DENOM = 10_000
export const DEFAULT_FEE_BPS = 250 // 2.5%
export const MAX_FEE_BPS = 1_000 // 10.0% hard on-chain cap

export const MS_IDLE = 0
export const MS_IN_REVIEW = 1
export const MS_APPROVED = 2

export const explorerUrl = (kind: 'address' | 'tx', value: string) =>
  `https://explorer.solana.com/${kind}/${value}?cluster=devnet`

export type Category = { id: number; cover: string; icon: LucideIcon; hue: number }
export const CATEGORIES: Category[] = [
  { id: 0, cover: '/covers/tech.jpg', icon: Cpu, hue: 190 },
  { id: 1, cover: '/covers/art.jpg', icon: Palette, hue: 320 },
  { id: 2, cover: '/covers/music.jpg', icon: Music, hue: 290 },
  { id: 3, cover: '/covers/games.jpg', icon: Gamepad2, hue: 100 },
  { id: 4, cover: '/covers/community.jpg', icon: Users, hue: 30 },
  { id: 5, cover: '/covers/education.jpg', icon: GraduationCap, hue: 215 },
  { id: 6, cover: '/covers/environment.jpg', icon: Leaf, hue: 150 },
  { id: 7, cover: '/covers/charity.jpg', icon: HeartHandshake, hue: 340 },
]
export const categoryOf = (id: number) => CATEGORIES[id] ?? CATEGORIES[0]

// ---------------------------------------------------------------------------
// PDAs
// ---------------------------------------------------------------------------
export function treasuryPda() {
  return PublicKey.findProgramAddressSync([Buffer.from('treasury')], PROGRAM_ID)[0]
}

export function campaignPda(creator: PublicKey, id: BN) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('campaign'), creator.toBuffer(), id.toArrayLike(Buffer, 'le', 8)],
    PROGRAM_ID,
  )[0]
}

export function contributionPda(campaign: PublicKey, donor: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from('contribution'), campaign.toBuffer(), donor.toBuffer()], PROGRAM_ID)[0]
}

// ---------------------------------------------------------------------------
// View models
// ---------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawAccount = any

export type Treasury = {
  address: PublicKey
  key: string
  admin: PublicKey
  feeBps: number
  totalCollected: number
  totalWithdrawn: number
  availableFees: number
  payoutsCount: number
  paused: boolean
}

export type Campaign = {
  address: PublicKey
  key: string
  creator: PublicKey
  id: BN
  title: string
  description: string
  imageUrl: string
  category: number
  goal: number
  raised: number
  withdrawn: number
  refunded: number
  donorsCount: number
  refundedDonors: number
  updatesCount: number
  createdAt: number
  deadline: number
  cancelled: boolean
  frozen: boolean
  tranche1Bps: number
  tranche2Bps: number
  tranche3Bps: number
  currentMilestone: number
  milestoneState: number
  reviewWindow: number
  reviewEndsAt: number
  milestoneDeadline: number
  approveVotes: number
  vetoVotes: number
  proofSummary: string
  proofUrl: string
}

export type Contribution = {
  address: PublicKey
  campaign: PublicKey
  donor: PublicKey
  amount: number
  donationsCount: number
  firstAt: number
  lastAt: number
  lastVotedMilestone: number
}

const num = (v: BN | number | undefined) => (v == null ? 0 : typeof v === 'number' ? v : v.toNumber())

export function toTreasury(address: PublicKey, a: RawAccount): Treasury {
  return {
    address,
    key: address.toBase58(),
    admin: a.admin,
    feeBps: a.feeBps ?? DEFAULT_FEE_BPS,
    totalCollected: num(a.totalCollected),
    totalWithdrawn: num(a.totalWithdrawn),
    availableFees: num(a.availableFees),
    payoutsCount: a.payoutsCount ?? 0,
    paused: !!a.paused,
  }
}

export function toCampaign(address: PublicKey, a: RawAccount): Campaign {
  return {
    address,
    key: address.toBase58(),
    creator: a.creator,
    id: a.id,
    title: a.title,
    description: a.description,
    imageUrl: a.imageUrl,
    category: a.category,
    goal: num(a.goal),
    raised: num(a.raised),
    withdrawn: num(a.withdrawn),
    refunded: num(a.refunded),
    donorsCount: a.donorsCount ?? 0,
    refundedDonors: a.refundedDonors ?? 0,
    updatesCount: a.updatesCount ?? 0,
    createdAt: num(a.createdAt),
    deadline: num(a.deadline),
    cancelled: !!a.cancelled,
    frozen: !!a.frozen,
    tranche1Bps: a.tranche1Bps ?? 3000,
    tranche2Bps: a.tranche2Bps ?? 3500,
    tranche3Bps: a.tranche3Bps ?? 3500,
    currentMilestone: a.currentMilestone ?? 0,
    milestoneState: a.milestoneState ?? 0,
    reviewWindow: num(a.reviewWindow),
    reviewEndsAt: num(a.reviewEndsAt),
    milestoneDeadline: num(a.milestoneDeadline),
    approveVotes: num(a.approveVotes),
    vetoVotes: num(a.vetoVotes),
    proofSummary: a.proofSummary ?? '',
    proofUrl: a.proofUrl ?? '',
  }
}

export function toContribution(address: PublicKey, a: RawAccount): Contribution {
  return {
    address,
    campaign: a.campaign,
    donor: a.donor,
    amount: num(a.amount),
    donationsCount: a.donationsCount ?? 0,
    firstAt: num(a.firstAt),
    lastAt: num(a.lastAt),
    lastVotedMilestone: a.lastVotedMilestone ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Lifecycle, Protocol Fee & Anti-Scam Milestone Rules (mirror programs/spark/src/lib.rs)
// ---------------------------------------------------------------------------
export type Status = 'live' | 'funded' | 'successful' | 'completed' | 'failed' | 'cancelled' | 'frozen'

export const nowSec = () => Math.floor(Date.now() / 1000)

export function statusOf(c: Campaign, now = nowSec()): Status {
  if (c.cancelled) return 'cancelled'
  if (c.frozen) return 'frozen'
  if (c.currentMilestone >= 3) return 'completed'
  const reached = c.raised >= c.goal
  if (now < c.deadline) return reached ? 'funded' : 'live'
  return reached ? 'successful' : 'failed'
}

export const isActive = (c: Campaign, now = nowSec()) =>
  !c.cancelled && !c.frozen && c.currentMilestone < 3 && now < c.deadline

export const isRefundable = (c: Campaign, now = nowSec()) =>
  c.cancelled || c.frozen || (now >= c.deadline && c.raised < c.goal)

export function trancheBpsAt(c: Campaign, milestone: number): number {
  if (milestone === 0) return c.tranche1Bps
  if (milestone === 1) return c.tranche2Bps
  return c.tranche3Bps
}

export function cumulativeBpsAt(c: Campaign, milestone: number): number {
  if (milestone === 0) return c.tranche1Bps
  if (milestone === 1) return c.tranche1Bps + c.tranche2Bps
  return BPS_DENOM
}

export function milestoneAmount(c: Campaign, milestone: number): number {
  const base = Math.max(c.raised, c.goal)
  const t1 = Math.floor((base * c.tranche1Bps) / BPS_DENOM)
  const t2 = Math.floor((base * (c.tranche1Bps + c.tranche2Bps)) / BPS_DENOM) - t1
  const t3 = Math.max(0, base - t1 - t2)
  if (milestone === 0) return t1
  if (milestone === 1) return t2
  return t3
}

export function isMilestoneUnlocked(c: Campaign, now = nowSec()): boolean {
  if (c.cancelled || c.frozen || c.raised < c.goal || c.currentMilestone >= 3) return false
  if (c.currentMilestone === 0) return true
  if (c.milestoneState === MS_APPROVED) return true
  if (c.milestoneState === MS_IN_REVIEW && now >= c.reviewEndsAt && c.vetoVotes * 2 <= c.raised) return true
  return false
}

export function withdrawable(c: Campaign, now = nowSec()): number {
  if (!isMilestoneUnlocked(c, now)) return 0
  const cumBps = cumulativeBpsAt(c, c.currentMilestone)
  const unlocked = Math.floor((c.raised * cumBps) / BPS_DENOM)
  return Math.max(0, unlocked - c.withdrawn)
}

export function feeBreakdown(grossLamports: number, treasury: Treasury | null) {
  const feeBps = !treasury || treasury.paused ? 0 : treasury.feeBps
  const fee = Math.floor((grossLamports * feeBps) / BPS_DENOM)
  return { fee, net: Math.max(0, grossLamports - fee), feeBps, feePct: feeBps / 100 }
}

export function canSubmitProof(c: Campaign): boolean {
  return (
    !c.cancelled &&
    !c.frozen &&
    c.raised >= c.goal &&
    (c.currentMilestone === 1 || c.currentMilestone === 2) &&
    c.milestoneState === MS_IDLE
  )
}

export function canVoteMilestone(c: Campaign, contribution: Contribution | null | undefined): boolean {
  return (
    !c.cancelled &&
    !c.frozen &&
    c.milestoneState === MS_IN_REVIEW &&
    !!contribution &&
    contribution.amount > 0 &&
    contribution.lastVotedMilestone < c.currentMilestone
  )
}

export function canFreezeAbandoned(c: Campaign, contribution: Contribution | null | undefined, now = nowSec()): boolean {
  return (
    !c.cancelled &&
    !c.frozen &&
    !!contribution &&
    contribution.amount > 0 &&
    c.currentMilestone >= 1 &&
    c.currentMilestone < 3 &&
    c.milestoneState === MS_IDLE &&
    c.milestoneDeadline > 0 &&
    now >= c.milestoneDeadline
  )
}

export function estimatedRefund(c: Campaign, contribution: Contribution | null | undefined): number {
  if (!contribution || contribution.amount <= 0) return 0
  if (c.withdrawn === 0) return contribution.amount
  const remainingPool = Math.max(0, c.raised - c.withdrawn)
  const vaultLeft = Math.max(0, remainingPool - c.refunded)
  const share = Math.floor((contribution.amount * remainingPool) / Math.max(1, c.raised))
  return Math.min(share, vaultLeft)
}

export const canCancel = (c: Campaign) => !c.cancelled && !c.frozen && c.withdrawn === 0

export function canClose(c: Campaign, now = nowSec()) {
  const paidOut =
    !c.cancelled && !c.frozen && c.raised >= c.goal && c.withdrawn === c.raised && (c.currentMilestone >= 3 || now >= c.deadline)
  const refundedAll = isRefundable(c, now) && c.refundedDonors === c.donorsCount
  return paidOut || refundedAll
}

export const progressOf = (c: Campaign) => (c.goal > 0 ? c.raised / c.goal : 0)

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export const toLamports = (sol: number) => new BN(Math.round(sol * LAMPORTS_PER_SOL))

export function fmtSol(lamports: number, maxDecimals = 3) {
  const sol = lamports / LAMPORTS_PER_SOL
  const decimals = sol !== 0 && Math.abs(sol) < 0.01 ? 4 : maxDecimals
  return sol.toLocaleString('en-US', { maximumFractionDigits: decimals, minimumFractionDigits: 0 })
}

export const shortAddr = (pk: PublicKey | string, n = 4) => {
  const s = typeof pk === 'string' ? pk : pk.toBase58()
  return `${s.slice(0, n)}…${s.slice(-n)}`
}

export const byteLen = (s: string) => new TextEncoder().encode(s).length

export function coverFor(c: Pick<Campaign, 'imageUrl' | 'category'>) {
  return c.imageUrl?.trim() ? c.imageUrl : categoryOf(c.category).cover
}
