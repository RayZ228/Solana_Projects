import { LAMPORTS_PER_SOL } from '@solana/web3.js'
import { byteLen } from './spark'

export type RiskLevel = 'low' | 'medium' | 'elevated'

export type TranchePlan = {
  tranche1Bps: number
  tranche2Bps: number
  tranche3Bps: number
  tranche1Pct: number
  tranche2Pct: number
  tranche3Pct: number
  escrowProtectedPct: number
  reviewWindowSec: number
  startLamports: number
  mvpLamports: number
  finalLamports: number
  trustScore: number
  riskLevel: RiskLevel
  factors: {
    categoryBasePct: number
    goalAdjPct: number
    durationAdjPct: number
  }
}

const CATEGORY_BASE_BPS: Record<number, number> = {
  0: 3000, // Technology
  1: 2500, // Art & Design
  2: 2500, // Music
  3: 3200, // Games
  4: 2000, // Community
  5: 2200, // Education
  6: 2800, // Environment
  7: 2500, // Charity & Health
}

/**
 * Deterministic Mathematical Budget & Anti-Scam Analyzer.
 * Produces the exact same basis-point tranche split and review window
 * as `analyze_tranches()` inside `programs/spark/src/lib.rs`.
 */
export function analyzeProject(
  category: number,
  goalLamports: number,
  durationSec: number,
  description = '',
): TranchePlan {
  const safeGoal = Math.max(0, Math.floor(goalLamports))
  const safeDur = Math.max(60, Math.floor(durationSec))

  const baseBps = CATEGORY_BASE_BPS[category] ?? 2500

  let goalAdj = 0
  if (safeGoal <= 1 * LAMPORTS_PER_SOL) goalAdj = 0
  else if (safeGoal <= 10 * LAMPORTS_PER_SOL) goalAdj = -200
  else if (safeGoal <= 50 * LAMPORTS_PER_SOL) goalAdj = -500
  else goalAdj = -800

  let durAdj = 0
  if (safeDur <= 86_400) durAdj = 200
  else if (safeDur >= 14 * 86_400) durAdj = -200

  const t1 = Math.max(1800, Math.min(3500, baseBps + goalAdj + durAdj))
  const t2 = t1 >= 2800 ? 3500 : 4000
  const t3 = 10_000 - t1 - t2

  let reviewWindowSec = 600
  if (safeDur <= 3600) reviewWindowSec = 120
  else if (safeDur <= 7 * 86_400) reviewWindowSec = 300

  const startLamports = Math.floor((safeGoal * t1) / 10_000)
  const mvpLamports = Math.floor((safeGoal * (t1 + t2)) / 10_000) - startLamports
  const finalLamports = Math.max(0, safeGoal - startLamports - mvpLamports)

  // Anti-scam Trust Score (0-100): higher = safer for backers
  const escrowProtectedPct = Math.round(((10_000 - t1) / 100) * 10) / 10
  let score = 58
  // Higher escrow lock % improves safety
  score += Math.round((escrowProtectedPct - 65) * 1.1)
  // Detailed story increases transparency
  const descBytes = byteLen(description.trim())
  if (descBytes >= 180) score += 14
  else if (descBytes >= 60) score += 8
  else if (descBytes > 0) score += 3
  else score -= 10
  // Very large goals carry higher inherent risk
  const goalSol = safeGoal / LAMPORTS_PER_SOL
  if (goalSol > 50) score -= 10
  else if (goalSol > 15) score -= 4
  else if (goalSol >= 0.01) score += 4
  // Longer review window slightly increases auditability
  if (reviewWindowSec >= 300) score += 4

  const trustScore = Math.max(25, Math.min(98, score))
  const riskLevel: RiskLevel = trustScore >= 75 ? 'low' : trustScore >= 55 ? 'medium' : 'elevated'

  return {
    tranche1Bps: t1,
    tranche2Bps: t2,
    tranche3Bps: t3,
    tranche1Pct: t1 / 100,
    tranche2Pct: t2 / 100,
    tranche3Pct: t3 / 100,
    escrowProtectedPct,
    reviewWindowSec,
    startLamports,
    mvpLamports,
    finalLamports,
    trustScore,
    riskLevel,
    factors: {
      categoryBasePct: baseBps / 100,
      goalAdjPct: goalAdj / 100,
      durationAdjPct: durAdj / 100,
    },
  }
}
