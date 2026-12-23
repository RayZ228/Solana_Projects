import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import confetti from 'canvas-confetti'
import { useWorld } from '../components/SparkWorld'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Lock,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  ThumbsUp,
  Trash2,
  Unlock,
} from 'lucide-react'
import { useActivity, useSpark } from '../state/spark'
import { useSparkActions } from '../state/actions'
import { useToast } from '../state/toast'
import { useI18n, type TKey } from '../lib/i18n'
import {
  LIMITS,
  MIN_DONATION_SOL,
  MS_APPROVED,
  MS_IN_REVIEW,
  PROGRAM_ID,
  byteLen,
  canCancel,
  canClose,
  canFreezeAbandoned,
  canSubmitProof,
  canVoteMilestone,
  categoryOf,
  coverFor,
  estimatedRefund,
  explorerUrl,
  feeBreakdown,
  fmtSol,
  isActive,
  isMilestoneUnlocked,
  isRefundable,
  milestoneAmount,
  progressOf,
  shortAddr,
  statusOf,
  toLamports,
  trancheBpsAt,
  withdrawable,
} from '../lib/spark'
import { fmtDate, fmtDuration, splitDuration, timeAgo, useNow } from '../lib/time'

type Tab = 'milestones' | 'story' | 'updates' | 'backers' | 'onchain'
const QUICK_AMOUNTS = ['0.05', '0.1', '0.5', '1']
const SEEN_FREEZE_CAMPAIGNS = new Set<string>()

export default function CampaignDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t, lang } = useI18n()
  const toast = useToast()
  const { publicKey } = useWallet()
  const { campaigns, contributions, treasury, loading } = useSpark()
  const { setScene, setVoteMood, setTranches, setFrostPreview, pulse, triggerFreezeSplash } = useWorld()
  const { donate, withdraw, submitMilestoneProof, voteMilestone, freezeCampaign, cancel, close, postUpdate, refund } =
    useSparkActions()
  const now = useNow(1000)

  const [tab, setTab] = useState<Tab>('milestones')
  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [updateText, setUpdateText] = useState('')
  const [proofSummary, setProofSummary] = useState('')
  const [proofUrl, setProofUrl] = useState('')
  const [formErr, setFormErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const campaign = campaigns.find((c) => c.key === id)
  const fallbackCover = campaign ? categoryOf(campaign.category).cover : '/covers/tech.jpg'
  const preferredCover = campaign ? coverFor(campaign) : fallbackCover
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imgSrc = failedUrl === preferredCover ? fallbackCover : preferredCover

  const { items: activity } = useActivity(campaign?.address ?? null, 15)
  const updates = useMemo(() => activity.filter((a) => a.kind === 'update'), [activity])

  const campaignBackers = useMemo(() => {
    if (!campaign) return []
    return contributions
      .filter((k) => k.campaign.equals(campaign.address) && k.amount > 0)
      .sort((a, b) => b.amount - a.amount)
  }, [campaign, contributions])

  const myContribution =
    publicKey && campaign
      ? contributions.find((k) => k.campaign.equals(campaign.address) && k.donor.equals(publicKey))
      : null

  // Sync the live 3D WebGL scene to this campaign's real on-chain state!
  const campStatus = campaign ? statusOf(campaign, now) : null
  const campReviewActive = campaign ? campaign.milestoneState === MS_IN_REVIEW && now < campaign.reviewEndsAt : false
  const campApproveRatio = campaign && campaign.raised > 0 ? campaign.approveVotes / campaign.raised : 0
  const campVetoRatio = campaign && campaign.raised > 0 ? campaign.vetoVotes / campaign.raised : 0
  const campT1 = campaign ? campaign.tranche1Bps / 10_000 : 0.28
  const campT2 = campaign ? campaign.tranche2Bps / 10_000 : 0.35
  const campKey = campaign?.key ?? ''
  const campTitle = campaign?.title ?? ''
  const campFrozen = campaign?.frozen ?? false
  const campRaised = campaign?.raised ?? 0
  const campEscrowLeft = campaign ? Math.max(0, campaign.raised - campaign.withdrawn - campaign.refunded) : 0
  const campProtectedPct = campRaised > 0 ? Math.round((campEscrowLeft / campRaised) * 100) : 0
  const prevFrozenRef = useRef<{ key: string; frozen: boolean }>({ key: '', frozen: false })

  useEffect(() => {
    if (!campStatus) return
    setTranches(campT1, campT2)
    if (campStatus === 'frozen') {
      setScene('freeze', 0.22)
    } else if (campStatus === 'failed' || campStatus === 'cancelled') {
      setScene('refund', 0.16)
    } else if (campReviewActive) {
      setScene('vote', 0.24)
      setVoteMood(campApproveRatio, campVetoRatio)
    } else if (campStatus === 'completed') {
      setScene('next', 0.16)
    } else if (campStatus === 'funded' || campStatus === 'successful') {
      setScene('proof', 0.16)
    } else {
      setScene('vault', 0.24)
    }
  }, [campStatus, campReviewActive, campApproveRatio, campVetoRatio, campT1, campT2, setScene, setVoteMood, setTranches])

  // Fire Slide 7 Glacial Ice Freeze animation when a campaign freezes live OR on first visit to a frozen campaign!
  useEffect(() => {
    if (!campKey) return
    const prev = prevFrozenRef.current
    const flippedLive = prev.key === campKey && !prev.frozen && campFrozen
    prevFrozenRef.current = { key: campKey, frozen: campFrozen }

    if (campFrozen && (flippedLive || !SEEN_FREEZE_CAMPAIGNS.has(campKey))) {
      SEEN_FREEZE_CAMPAIGNS.add(campKey)
      triggerFreezeSplash({
        campaignTitle: campTitle,
        protectedSol: fmtSol(campEscrowLeft),
        protectedPct: campProtectedPct,
        reason: flippedLive ? 'veto' : 'frozen',
      })
    }
  }, [campKey, campTitle, campFrozen, campEscrowLeft, campProtectedPct, triggerFreezeSplash])

  if (loading && !campaign) {
    return (
      <div className="page" style={{ padding: 64, textAlign: 'center' }}>
        {t('campaign.loading')}
      </div>
    )
  }

  if (!campaign) {
    return (
      <div className="page">
        <div className="container">
          <div className="card empty" style={{ maxWidth: 480, margin: '40px auto' }}>
            <h3>{t('campaign.notFound')}</h3>
            <p>{t('campaign.notFoundDesc')}</p>
            <Link to="/" className="btn btn--ghost">
              {t('campaign.back')}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const status = statusOf(campaign, now)
  const progress = progressOf(campaign)
  const pct = Math.round(progress * 100)
  const barWidth = Math.min(progress * 100, 100)
  const progressClass =
    status === 'funded' || status === 'successful' || status === 'completed'
      ? 'progress--done'
      : status === 'failed' || status === 'cancelled' || status === 'frozen'
        ? 'progress--muted'
        : ''

  const isCreator = !!publicKey?.equals(campaign.creator)
  const active = isActive(campaign, now)
  const remaining = Math.max(0, campaign.deadline - now)
  const cd = splitDuration(remaining)
  const availWithdraw = withdrawable(campaign, now)
  const feeInfo = feeBreakdown(availWithdraw, treasury)
  const milestoneUnlocked = isMilestoneUnlocked(campaign, now)
  const needsProof = canSubmitProof(campaign)
  const canVote = canVoteMilestone(campaign, myContribution)
  const canFreeze = canFreezeAbandoned(campaign, myContribution, now)
  const myRefundAmt = estimatedRefund(campaign, myContribution)
  const escrowRemaining = Math.max(0, campaign.raised - campaign.withdrawn - campaign.refunded)

  const msgBytes = byteLen(message.trim())
  const updBytes = byteLen(updateText.trim())
  const proofBytes = byteLen(proofSummary.trim())
  const proofUrlBytes = byteLen(proofUrl.trim())
  const cat = categoryOf(campaign.category)
  const CatIcon = cat.icon

  const approvePct = campaign.raised > 0 ? Math.min(100, Math.round((campaign.approveVotes / campaign.raised) * 100)) : 0
  const vetoPct = campaign.raised > 0 ? Math.min(100, Math.round((campaign.vetoVotes / campaign.raised) * 100)) : 0
  const reviewRemaining = Math.max(0, campaign.reviewEndsAt - now)

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!publicKey) return
    const a = parseFloat(amount)
    if (!Number.isFinite(a) || a < MIN_DONATION_SOL) {
      setFormErr(t('err.DonationTooSmall'))
      return
    }
    if (msgBytes > LIMITS.message) {
      setFormErr(t('err.MessageTooLong'))
      return
    }
    setFormErr(null)
    setBusy(true)
    try {
      const sig = await donate(campaign, toLamports(a), message)
      if (sig) {
        setAmount('')
        setMessage('')
        pulse('#19f0a8', 1.15)
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleWithdraw = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      const sig = await withdraw(campaign)
      if (sig) {
        pulse('#19f0a8', 1.35)
        confetti({ particleCount: 50, spread: 50, origin: { y: 0.7 } })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!publicKey || !proofSummary.trim() || proofBytes > LIMITS.proofSummary || proofUrlBytes > LIMITS.proofUrl) return
    setBusy(true)
    try {
      const sig = await submitMilestoneProof(campaign, proofSummary, proofUrl)
      if (sig) {
        setProofSummary('')
        setProofUrl('')
        pulse('#a66bff', 0.95)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleVote = async (approve: boolean) => {
    if (!publicKey) return
    setBusy(true)
    setFrostPreview(0)
    const willTriggerFreeze =
      !approve && !!myContribution && (campaign.vetoVotes + myContribution.amount) * 2 > campaign.raised
    const willUnlockApprove =
      approve && !!myContribution && (campaign.approveVotes + myContribution.amount) * 2 > campaign.raised
    try {
      const sig = await voteMilestone(campaign, approve)
      if (sig && willTriggerFreeze) {
        SEEN_FREEZE_CAMPAIGNS.add(campaign.key)
        const protectedPct = campaign.raised > 0 ? Math.round((escrowRemaining / campaign.raised) * 100) : 0
        triggerFreezeSplash({
          campaignTitle: campaign.title,
          protectedSol: fmtSol(escrowRemaining),
          protectedPct,
          reason: 'veto',
        })
      } else if (sig && approve) {
        pulse('#19f0a8', willUnlockApprove ? 1.45 : 1.0)
        if (willUnlockApprove) {
          setScene('proof', 0.22)
          confetti({ particleCount: 65, spread: 65, origin: { y: 0.7 } })
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const handleFreeze = async () => {
    if (!publicKey) return
    setBusy(true)
    setFrostPreview(0)
    try {
      const sig = await freezeCampaign(campaign)
      if (sig) {
        SEEN_FREEZE_CAMPAIGNS.add(campaign.key)
        const protectedPct = campaign.raised > 0 ? Math.round((escrowRemaining / campaign.raised) * 100) : 0
        triggerFreezeSplash({
          campaignTitle: campaign.title,
          protectedSol: fmtSol(escrowRemaining),
          protectedPct,
          reason: 'ghost',
        })
      }
    } finally {
      setBusy(false)
    }
  }

  const handleRefund = async () => {
    if (!publicKey || !myContribution) return
    setBusy(true)
    try {
      const sig = await refund(campaign)
      if (sig) pulse('#3ee0ff', 1.1)
    } finally {
      setBusy(false)
    }
  }

  const handleCancel = async () => {
    if (!publicKey || !window.confirm(t('campaign.confirmCancel'))) return
    setBusy(true)
    try {
      await cancel(campaign)
    } finally {
      setBusy(false)
    }
  }

  const handleClose = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      const sig = await close(campaign)
      if (sig) navigate('/dashboard')
    } finally {
      setBusy(false)
    }
  }

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!publicKey || !updateText.trim() || updBytes > LIMITS.update) return
    setBusy(true)
    try {
      const sig = await postUpdate(campaign, updateText)
      if (sig) setUpdateText('')
    } finally {
      setBusy(false)
    }
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.push({ type: 'info', title: t('campaign.linkCopied') })
    } catch {
      // clipboard unavailable
    }
  }

  const renderMilestoneStage = (idx: 0 | 1 | 2) => {
    const bps = trancheBpsAt(campaign, idx)
    const solAmt = milestoneAmount(campaign, idx)
    const isPaid = campaign.currentMilestone > idx
    const isCurrent = campaign.currentMilestone === idx && !campaign.cancelled && !campaign.frozen

    let cardMod = ''
    let statusBadgeClass = 'badge--glass'
    let statusLabel = t('ms.locked')
    let Icon = Lock

    if (isPaid) {
      cardMod = 'ms-card--paid'
      statusBadgeClass = 'badge--live'
      statusLabel = t('ms.paid')
      Icon = CheckCircle2
    } else if (campaign.frozen) {
      cardMod = 'ms-card--frozen'
      statusBadgeClass = 'badge--frozen'
      statusLabel = t('ms.frozen')
      Icon = ShieldAlert
    } else if (isCurrent && campaign.raised >= campaign.goal) {
      cardMod = 'ms-card--active'
      if (idx === 0 || milestoneUnlocked) {
        statusBadgeClass = 'badge--live'
        statusLabel = campaign.milestoneState === MS_APPROVED ? t('ms.approved') : t('ms.ready')
        Icon = Unlock
      } else if (campaign.milestoneState === MS_IN_REVIEW) {
        statusBadgeClass = 'badge--funded'
        statusLabel = t('ms.inReview')
        Icon = Clock
      } else {
        statusBadgeClass = 'badge--failed'
        statusLabel = t('ms.needsProof')
        Icon = ShieldCheck
      }
    }

    const showProofCard =
      isCurrent && idx > 0 && (campaign.milestoneState === MS_IN_REVIEW || campaign.milestoneState === MS_APPROVED)

    return (
      <div key={idx} className={`ms-card ${cardMod}`}>
        <div className="ms-card__head">
          <div>
            <div className="ms-card__title">
              <Icon size={17} color={isPaid ? 'var(--mint)' : campaign.frozen ? 'var(--red)' : 'var(--violet)'} />
              <span>{t(`ms.stage${idx}` as TKey)}</span>
              <span className={`badge ${statusBadgeClass}`}>{statusLabel}</span>
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
              {t(`ms.stage${idx}Desc` as TKey)}
            </p>
          </div>
          <div className="ms-card__amt">
            {bps / 100}% · {fmtSol(solAmt)} SOL
          </div>
        </div>

        {/* Published Proof of Work + Backer Anti-Fraud Voting */}
        {showProofCard && (
          <div className="ms-proof">
            <div className="label">
              <span>{t('ms.proofLabel')}</span>
              <span className="dim">
                {campaign.milestoneState === MS_APPROVED || reviewRemaining === 0
                  ? t('ms.reviewDone')
                  : t('ms.reviewEnds', { t: fmtDuration(reviewRemaining, t) })}
              </span>
            </div>
            <p style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{campaign.proofSummary}</p>
            {campaign.proofUrl && (
              <a
                href={campaign.proofUrl.startsWith('http') ? campaign.proofUrl : `https://${campaign.proofUrl}`}
                target="_blank"
                rel="noreferrer"
                className="toast__link"
                style={{ marginTop: 2 }}
              >
                {t('ms.openProof')} <ExternalLink size={12} />
              </a>
            )}

            {/* Stake-weighted vote bar */}
            <div style={{ marginTop: 8 }}>
              <div className="vote-bar">
                <div className="vote-bar__approve" style={{ width: `${approvePct}%` }} />
                <div className="vote-bar__veto" style={{ width: `${vetoPct}%` }} />
              </div>
              <div className="hint" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                <span style={{ color: 'var(--mint)' }}>
                  {t('ms.approveVotes', { pct: approvePct, sol: fmtSol(campaign.approveVotes) })}
                </span>
                <span style={{ color: 'var(--red)' }}>
                  {t('ms.vetoVotes', { pct: vetoPct, sol: fmtSol(campaign.vetoVotes) })}
                </span>
              </div>
            </div>

            {campaign.milestoneState === MS_IN_REVIEW && (
              <div style={{ marginTop: 8 }}>
                {canVote ? (
                  <div className="vote-actions">
                    <button
                      type="button"
                      className="btn btn--success btn--sm"
                      onClick={() => handleVote(true)}
                      disabled={busy}
                    >
                      <ThumbsUp size={14} />
                      {t('ms.approveBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      onClick={() => handleVote(false)}
                      onMouseEnter={() => setFrostPreview(0.9)}
                      onMouseLeave={() => setFrostPreview(0)}
                      disabled={busy}
                    >
                      <Flag size={14} />
                      {t('ms.vetoBtn')}
                    </button>
                  </div>
                ) : myContribution && myContribution.lastVotedMilestone >= campaign.currentMilestone ? (
                  <div className="hint">{t('ms.alreadyVoted')}</div>
                ) : (
                  <div className="hint">{t('ms.onlyBackers')}</div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Creator Submit Proof Form */}
        {isCreator && isCurrent && needsProof && (
          <form onSubmit={handleSubmitProof} className="ms-proof" style={{ gap: 10 }}>
            <div className="label">
              <span>{t('ms.submitTitle', { n: idx + 1 })}</span>
              <span className={`counter ${proofBytes > LIMITS.proofSummary ? 'over' : ''}`}>
                {proofBytes}/{LIMITS.proofSummary}
              </span>
            </div>
            <textarea
              className="textarea"
              style={{ minHeight: 76 }}
              value={proofSummary}
              onChange={(e) => setProofSummary(e.target.value)}
              placeholder={t('ms.summaryPh')}
              disabled={busy}
              required
            />
            <div className="field" style={{ gap: 4 }}>
              <div className="label">
                <span className="dim">{t('ms.urlPh')}</span>
                <span className={`counter ${proofUrlBytes > LIMITS.proofUrl ? 'over' : ''}`}>
                  {proofUrlBytes}/{LIMITS.proofUrl}
                </span>
              </div>
              <input
                type="text"
                className="input"
                value={proofUrl}
                onChange={(e) => setProofUrl(e.target.value)}
                placeholder="https://github.com/... or https://demo..."
                disabled={busy}
              />
            </div>
            <div>
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={busy || !proofSummary.trim() || proofBytes > LIMITS.proofSummary || proofUrlBytes > LIMITS.proofUrl}
              >
                <Send size={14} />
                {t('ms.submitBtn')}
              </button>
            </div>
          </form>
        )}

        {/* Creator Withdraw Current Milestone */}
        {isCreator && isCurrent && availWithdraw > 0 && (
          <div>
            <button type="button" onClick={handleWithdraw} disabled={busy} className="btn btn--success btn--sm">
              <Unlock size={14} />
              {t('ms.withdrawBtn', { n: idx + 1, amount: fmtSol(availWithdraw) })}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="page">
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Link to="/" className="back-link" style={{ marginBottom: 0 }}>
            <ArrowLeft size={16} />
            {t('campaign.back')}
          </Link>
          <button type="button" className="btn btn--ghost btn--sm" onClick={share}>
            <Share2 size={14} />
            {t('campaign.share')}
          </button>
        </div>

        <div className="cp">
          {/* Left Column */}
          <div>
            <div className="cp__cover">
              <img
                src={imgSrc}
                alt={campaign.title}
                onError={() => {
                  if (imgSrc !== fallbackCover) setFailedUrl(preferredCover)
                }}
              />
              <div className="ccard__badges">
                <span className="badge badge--glass">
                  <CatIcon size={12} />
                  {t(`cat.${cat.id}` as TKey)}
                </span>
                <span className={`badge badge--${status}`}>
                  {status === 'live' && <span className="dot" />}
                  {t(`status.${status}` as TKey)}
                </span>
              </div>
            </div>

            <div className="cp__head">
              <h1 className="cp__title">{campaign.title}</h1>
              <div className="cp__byline">
                <span className="creator-chip">
                  {t('campaign.by')}{' '}
                  <a href={explorerUrl('address', campaign.creator.toBase58())} target="_blank" rel="noreferrer" className="mono">
                    <b>{shortAddr(campaign.creator, 6)}</b>
                  </a>
                  {isCreator && <span className="you-tag">{t('campaign.you')}</span>}
                </span>
                <span className="sep" />
                <span>
                  {t('campaign.created')}: {fmtDate(campaign.createdAt, lang)}
                </span>
              </div>
            </div>

            <div className="cp__tabs">
              <button
                type="button"
                className={`cp__tab ${tab === 'milestones' ? 'active' : ''}`}
                onClick={() => setTab('milestones')}
              >
                <ShieldCheck size={15} />
                {t('ms.tab')}
                <span className="count">{Math.min(campaign.currentMilestone, 3)}/3</span>
              </button>
              <button type="button" className={`cp__tab ${tab === 'story' ? 'active' : ''}`} onClick={() => setTab('story')}>
                {t('campaign.tabs.story')}
              </button>
              <button type="button" className={`cp__tab ${tab === 'updates' ? 'active' : ''}`} onClick={() => setTab('updates')}>
                {t('campaign.tabs.updates')}
                <span className="count">{Math.max(campaign.updatesCount, updates.length)}</span>
              </button>
              <button type="button" className={`cp__tab ${tab === 'backers' ? 'active' : ''}`} onClick={() => setTab('backers')}>
                {t('campaign.tabs.backers')}
                <span className="count">{campaignBackers.length}</span>
              </button>
              <button type="button" className={`cp__tab ${tab === 'onchain' ? 'active' : ''}`} onClick={() => setTab('onchain')}>
                {t('campaign.tabs.onchain')}
              </button>
            </div>

            <div className="cp__tabbody">
              {tab === 'milestones' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {(() => {
                    const labels =
                      lang === 'ru'
                        ? ['Сбор', 'Старт', 'Отчёт', 'Голосование', 'MVP', 'Отчёт', 'Голосование', 'Финал']
                        : ['Funding', 'Start', 'Proof', 'Vote', 'MVP', 'Proof', 'Vote', 'Final']
                    const curStep =
                      campaign.currentMilestone >= 3
                        ? 8
                        : campaign.raised < campaign.goal
                          ? 0
                          : campaign.currentMilestone === 0
                            ? 1
                            : campaign.currentMilestone === 1
                              ? campaign.milestoneState === MS_IN_REVIEW
                                ? 3
                                : campaign.milestoneState === MS_APPROVED
                                  ? 4
                                  : 2
                              : campaign.milestoneState === MS_IN_REVIEW
                                ? 6
                                : campaign.milestoneState === MS_APPROVED
                                  ? 7
                                  : 5
                    return (
                      <ol className="ms-path" aria-label="Milestone progress">
                        {labels.map((lbl, i) => {
                          const cls =
                            campaign.frozen && i === curStep
                              ? 'frozen'
                              : i < curStep
                                ? 'ok'
                                : i === curStep
                                  ? 'now'
                                  : ''
                          return (
                            <li key={`${lbl}-${i}`} className={cls}>
                              {lbl}
                            </li>
                          )
                        })}
                      </ol>
                    )
                  })()}

                  <div className="card card--pad">
                    <h3 style={{ marginBottom: 6 }}>{t('ms.title')}</h3>
                    <p className="muted" style={{ fontSize: 13.5, marginBottom: 14 }}>
                      {t('ms.subtitle')}
                    </p>
                    <div className="tranche-bar">
                      <div className="tranche-bar__seg--0" style={{ width: `${campaign.tranche1Bps / 100}%` }} />
                      <div className="tranche-bar__seg--1" style={{ width: `${campaign.tranche2Bps / 100}%` }} />
                      <div className="tranche-bar__seg--2" style={{ width: `${campaign.tranche3Bps / 100}%` }} />
                    </div>
                  </div>

                  <div className="ms-list">
                    {renderMilestoneStage(0)}
                    {renderMilestoneStage(1)}
                    {renderMilestoneStage(2)}
                  </div>

                  {canFreeze && (
                    <button
                      type="button"
                      onClick={handleFreeze}
                      onMouseEnter={() => setFrostPreview(0.95)}
                      onMouseLeave={() => setFrostPreview(0)}
                      disabled={busy}
                      className="btn btn--danger btn--block"
                    >
                      <ShieldAlert size={16} />
                      {t('ms.freezeBtn')}
                    </button>
                  )}
                </div>
              )}

              {tab === 'story' && (
                <div className="card card--pad">
                  <p className="story">{campaign.description || '—'}</p>
                </div>
              )}

              {tab === 'updates' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {isCreator && !campaign.cancelled && !campaign.frozen && (
                    <form onSubmit={handlePostUpdate} className="card card--pad field">
                      <label className="label">
                        <span>{t('campaign.publish')}</span>
                        <span className={`counter ${updBytes > LIMITS.update ? 'over' : ''}`}>
                          {updBytes}/{LIMITS.update}
                        </span>
                      </label>
                      <textarea
                        className="textarea"
                        value={updateText}
                        onChange={(e) => setUpdateText(e.target.value)}
                        placeholder={t('campaign.updatePh')}
                        disabled={busy}
                      />
                      <div>
                        <button
                          type="submit"
                          className="btn btn--primary btn--sm"
                          disabled={busy || !updateText.trim() || updBytes > LIMITS.update}
                        >
                          <Send size={14} />
                          {t('campaign.publish')}
                        </button>
                      </div>
                    </form>
                  )}

                  {updates.length > 0 ? (
                    <div className="timeline">
                      {updates.map((u) => (
                        <div key={u.id} className="update">
                          <div className="update__head">
                            <b>{t('campaign.updateNo', { n: u.index ?? 1 })}</b>
                            <span>{timeAgo(u.time, t)}</span>
                          </div>
                          <p>{u.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="card empty">
                      <p>{t('campaign.noUpdates')}</p>
                    </div>
                  )}
                </div>
              )}

              {tab === 'backers' && (
                <div>
                  {campaignBackers.length > 0 ? (
                    <div className="board">
                      {campaignBackers.map((b, i) => (
                        <div key={b.address.toBase58()} className="board__row">
                          <div className="board__rank">{i + 1}</div>
                          <div className="board__who">
                            <a href={explorerUrl('address', b.donor.toBase58())} target="_blank" rel="noreferrer" className="mono">
                              {shortAddr(b.donor, 6)}
                            </a>
                            {publicKey?.equals(b.donor) && <span className="you-tag">{t('campaign.you')}</span>}
                          </div>
                          <div className="board__amt">
                            {fmtSol(b.amount)} SOL
                            <small>{t('campaign.donations', { n: b.donationsCount })}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="card empty">
                      <p>{t('campaign.noBackers')}</p>
                    </div>
                  )}
                </div>
              )}

              {tab === 'onchain' && (
                <div className="kv">
                  <div className="kv__row">
                    <span>{t('campaign.account')}</span>
                    <a href={explorerUrl('address', campaign.key)} target="_blank" rel="noreferrer" className="mono">
                      {shortAddr(campaign.key, 6)} <ExternalLink size={13} />
                    </a>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.program')}</span>
                    <a href={explorerUrl('address', PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer" className="mono">
                      {shortAddr(PROGRAM_ID, 6)} <ExternalLink size={13} />
                    </a>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.creator')}</span>
                    <a href={explorerUrl('address', campaign.creator.toBase58())} target="_blank" rel="noreferrer" className="mono">
                      {shortAddr(campaign.creator, 6)} <ExternalLink size={13} />
                    </a>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.goal')}</span>
                    <span className="mono">{fmtSol(campaign.goal)} SOL</span>
                  </div>
                  <div className="kv__row">
                    <span>{t('ms.escrowLeft')}</span>
                    <span className="mono">{fmtSol(escrowRemaining)} SOL</span>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.withdrawn')}</span>
                    <span className="mono">{fmtSol(campaign.withdrawn)} SOL</span>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.refunded')}</span>
                    <span className="mono">{fmtSol(campaign.refunded)} SOL</span>
                  </div>
                  <div className="kv__row">
                    <span>{t('campaign.deadline')}</span>
                    <span>{fmtDate(campaign.deadline, lang)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Funding Panel */}
          <aside className="card panel">
            <div>
              <div className="panel__raised">
                {fmtSol(campaign.raised)}
                <small>SOL</small>
              </div>
              <div className="panel__goal">{t('campaign.raised', { goal: fmtSol(campaign.goal) })}</div>
            </div>

            <div className={`progress progress--lg ${progressClass}`}>
              <div className="progress__bar" style={{ width: `${barWidth}%` }} />
            </div>

            <div className="panel__nums">
              <div className="panel__num">
                <b>{pct}%</b>
                <span>{t('campaign.funded')}</span>
              </div>
              <div className="panel__num">
                <b>{campaign.donorsCount}</b>
                <span>{t('campaign.backers')}</span>
              </div>
              <div className="panel__num">
                <b>{Math.min(campaign.currentMilestone, 3)}/3</b>
                <span>{t('ms.tab').split(' ')[0]}</span>
              </div>
            </div>

            {active && (
              <div className={`countdown ${remaining < 3600 ? 'countdown--urgent' : ''}`}>
                <div className="countdown__unit">
                  <b>{String(cd.d).padStart(2, '0')}</b>
                  <span>{t('time.d')}</span>
                </div>
                <div className="countdown__unit">
                  <b>{String(cd.h).padStart(2, '0')}</b>
                  <span>{t('time.h')}</span>
                </div>
                <div className="countdown__unit">
                  <b>{String(cd.m).padStart(2, '0')}</b>
                  <span>{t('time.m')}</span>
                </div>
                <div className="countdown__unit">
                  <b>{String(cd.s).padStart(2, '0')}</b>
                  <span>{t('time.s')}</span>
                </div>
              </div>
            )}

            {/* Status Notices */}
            {status === 'frozen' && (
              <div className="notice notice--danger" style={{ flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <ShieldAlert size={18} />
                  <div>{t('ms.frozenNote')}</div>
                </div>
                <button
                  type="button"
                  className="btn btn--sm btn--ice"
                  onClick={() =>
                    triggerFreezeSplash({
                      campaignTitle: campaign.title,
                      protectedSol: fmtSol(escrowRemaining),
                      protectedPct: campaign.raised > 0 ? Math.round((escrowRemaining / campaign.raised) * 100) : 0,
                      reason: 'frozen',
                    })
                  }
                >
                  <Snowflake size={14} />
                  {lang === 'ru' ? 'Повторить анимацию заморозки' : 'Replay Freeze Animation'}
                </button>
              </div>
            )}
            {status === 'cancelled' && (
              <div className="notice notice--danger">
                <ShieldAlert size={18} />
                <div>{t('campaign.cancelledNote')}</div>
              </div>
            )}
            {status === 'failed' && (
              <div className="notice notice--warn">
                <ShieldAlert size={18} />
                <div>{t('campaign.refundNote')}</div>
              </div>
            )}
            {status === 'completed' && (
              <div className="notice notice--success">
                <CheckCircle2 size={18} />
                <div>{t('ms.completedNote')}</div>
              </div>
            )}
            {campaign.raised >= campaign.goal && !campaign.cancelled && !campaign.frozen && status !== 'completed' && (
              <div className="notice notice--success">
                <CheckCircle2 size={18} />
                <div>{t('campaign.goalReachedNote')}</div>
              </div>
            )}

            {myContribution && myContribution.amount > 0 && (
              <div className="my-contrib">
                <span>{t('campaign.yourContribution')}</span>
                <b>{fmtSol(myContribution.amount)} SOL</b>
              </div>
            )}

            {/* Donate Form */}
            {active && (
              <form onSubmit={handleDonate} className="field" style={{ gap: 12 }}>
                <div className="quick">
                  {QUICK_AMOUNTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className={amount === q ? 'active' : ''}
                      onClick={() => setAmount(q)}
                      disabled={busy}
                    >
                      {q} SOL
                    </button>
                  ))}
                </div>

                <div className="input-group">
                  <input
                    type="number"
                    step="0.001"
                    min={MIN_DONATION_SOL}
                    className="input input--xl"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.1"
                    required
                    disabled={busy}
                  />
                  <span className="input-group__suffix">SOL</span>
                </div>

                <div className="field" style={{ gap: 6 }}>
                  <label className="label">
                    <span>{t('campaign.message')}</span>
                    <span className={`counter ${msgBytes > LIMITS.message ? 'over' : ''}`}>
                      {msgBytes}/{LIMITS.message}
                    </span>
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t('campaign.messagePh')}
                    disabled={busy}
                  />
                </div>

                {formErr && <div className="error-text">{formErr}</div>}

                {!publicKey ? (
                  <WalletMultiButton style={{ width: '100%', justifyContent: 'center' }} />
                ) : (
                  <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
                    {t('campaign.backThis')}
                  </button>
                )}
              </form>
            )}

            {/* Refund Button (100% or proportional after Anti-Scam Freeze) */}
            {isRefundable(campaign, now) && myContribution && myContribution.amount > 0 && (
              <button type="button" onClick={handleRefund} disabled={busy} className="btn btn--primary btn--lg btn--block">
                {campaign.frozen
                  ? t('ms.proportionalRefund', { amount: fmtSol(myRefundAmt) })
                  : `${t('campaign.refund')} (${fmtSol(myRefundAmt)} SOL)`}
              </button>
            )}

            {/* Creator Controls */}
            {isCreator && (
              <div className="creator-panel">
                <div className="creator-panel__title">{t('campaign.creatorPanel')}</div>

                {campaign.currentMilestone < 3 && !campaign.cancelled && !campaign.frozen && (
                  <>
                    <button
                      type="button"
                      onClick={handleWithdraw}
                      disabled={busy || availWithdraw <= 0}
                      className="btn btn--success btn--block"
                    >
                      {t('ms.withdrawBtn', { n: campaign.currentMilestone + 1, amount: fmtSol(availWithdraw) })}
                    </button>
                    {availWithdraw > 0 && feeInfo.fee > 0 && (
                      <div className="hint" style={{ textAlign: 'center' }}>
                        {t('ms.feePreview', {
                          net: fmtSol(feeInfo.net, 4),
                          pct: feeInfo.feePct,
                          fee: fmtSol(feeInfo.fee, 4),
                        })}
                      </div>
                    )}
                  </>
                )}

                {needsProof && (
                  <button
                    type="button"
                    onClick={() => setTab('milestones')}
                    className="btn btn--primary btn--block"
                  >
                    <Send size={15} />
                    {t('ms.submitTitle', { n: campaign.currentMilestone + 1 })}
                  </button>
                )}

                {canCancel(campaign) && (
                  <button type="button" onClick={handleCancel} disabled={busy} className="btn btn--danger btn--block">
                    {t('campaign.cancel')}
                  </button>
                )}

                {canClose(campaign, now) && (
                  <button type="button" onClick={handleClose} disabled={busy} className="btn btn--ghost btn--block">
                    <Trash2 size={15} />
                    {t('campaign.close')}
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
