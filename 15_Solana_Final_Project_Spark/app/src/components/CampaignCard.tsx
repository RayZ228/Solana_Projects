import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, ShieldCheck, Users } from 'lucide-react'
import { categoryOf, coverFor, fmtSol, isActive, progressOf, shortAddr, statusOf, type Campaign } from '../lib/spark'
import { useI18n, type TKey } from '../lib/i18n'
import { fmtDuration, useNow } from '../lib/time'
import { onSpotlightLeave, onSpotlightMove } from '../lib/spotlight'

export function CampaignCard({ campaign }: { campaign: Campaign }) {
  const { t } = useI18n()
  const now = useNow(15_000)
  const fallbackCover = categoryOf(campaign.category).cover
  const preferredCover = coverFor(campaign)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const imgSrc = failedUrl === preferredCover ? fallbackCover : preferredCover

  const progress = progressOf(campaign)
  const status = statusOf(campaign, now)
  const cat = categoryOf(campaign.category)
  const CatIcon = cat.icon

  const badgeClass = `badge--${status}`
  const statusText = t(`status.${status}` as TKey)
  const pct = Math.round(progress * 100)
  const barWidth = Math.min(progress * 100, 100)
  const progressClass =
    status === 'funded' || status === 'successful' || status === 'completed'
      ? 'progress--done'
      : status === 'failed' || status === 'cancelled' || status === 'frozen'
        ? 'progress--muted'
        : ''

  const remaining = Math.max(0, campaign.deadline - now)
  const active = isActive(campaign, now)
  const startPct = Math.round(campaign.tranche1Bps / 100)
  const escrowPct = 100 - startPct

  return (
    <Link
      to={`/campaign/${campaign.key}`}
      className="card ccard spotlight-card"
      onMouseMove={(e) => onSpotlightMove(e, 3.6)}
      onMouseLeave={onSpotlightLeave}
    >
      <div className="ccard__media">
        <img
          src={imgSrc}
          alt={campaign.title}
          loading="lazy"
          onError={() => {
            if (imgSrc !== fallbackCover) setFailedUrl(preferredCover)
          }}
        />
        <div className="ccard__badges">
          <span className="badge badge--glass">
            <CatIcon size={12} />
            {t(`cat.${cat.id}` as TKey)}
          </span>
          <span className={`badge ${badgeClass}`}>
            {status === 'live' && <span className="dot" />}
            {statusText}
          </span>
        </div>
        <div className="ccard__creator mono">{shortAddr(campaign.creator)}</div>
      </div>

      <div className="ccard__body">
        <h3 className="ccard__title">{campaign.title}</h3>
        <p className="ccard__desc">{campaign.description || '—'}</p>

        <div className="ccard__escrow">
          <ShieldCheck size={13} />
          <span>
            {startPct}% / {escrowPct}% Escrow · {Math.min(campaign.currentMilestone, 3)}/3
          </span>
        </div>

        <div className="ccard__money">
          <div className="ccard__raised">
            {fmtSol(campaign.raised)}
            <small>SOL {t('card.of', { goal: fmtSol(campaign.goal) })}</small>
          </div>
          <span className="ccard__pct">{pct}%</span>
        </div>

        <div className={`progress ${progressClass}`}>
          <div className="progress__bar" style={{ width: `${barWidth}%` }}></div>
        </div>

        <div className="ccard__meta">
          <span>
            <Users size={13} />
            {t('card.backers', { n: campaign.donorsCount })}
          </span>
          <span>
            <Clock size={13} />
            {active ? `${fmtDuration(remaining, t)} ${t('card.left')}` : t('card.ended')}
          </span>
        </div>
      </div>
    </Link>
  )
}
