import { useMemo } from 'react'
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { Link } from 'react-router-dom'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { useSpark } from '../state/spark'
import { useI18n } from '../lib/i18n'
import { estimatedRefund, fmtSol, isRefundable, withdrawable } from '../lib/spark'
import { useNow } from '../lib/time'
import { CampaignCard } from '../components/CampaignCard'
import { CountUp } from '../components/CountUp'
import { SeedButton } from '../components/SeedButton'

export default function Dashboard() {
  const { t } = useI18n()
  const { publicKey } = useWallet()
  const { campaigns, contributions, loading, error, refresh } = useSpark()
  const now = useNow(15_000)

  const myCampaigns = useMemo(() => {
    if (!publicKey) return []
    return campaigns.filter((c) => c.creator.equals(publicKey)).sort((a, b) => b.createdAt - a.createdAt)
  }, [campaigns, publicKey])

  const myBackings = useMemo(() => {
    if (!publicKey) return []
    return contributions
      .filter((k) => k.donor.equals(publicKey))
      .map((k) => {
        const c = campaigns.find((x) => x.address.equals(k.campaign))
        return c ? { campaign: c, contribution: k } : null
      })
      .filter((x): x is { campaign: (typeof campaigns)[number]; contribution: (typeof contributions)[number] } => x !== null)
      .sort((a, b) => b.campaign.createdAt - a.campaign.createdAt)
  }, [campaigns, contributions, publicKey])

  const dashStats = useMemo(() => {
    const raisedByMe = myCampaigns.reduce((s, c) => s + c.raised, 0)
    const availWithdraw = myCampaigns.reduce((s, c) => s + withdrawable(c, now), 0)
    const totalBacked = myBackings.reduce((s, b) => s + b.contribution.amount, 0)
    const availRefund = myBackings.reduce(
      (s, b) => (isRefundable(b.campaign, now) ? s + estimatedRefund(b.campaign, b.contribution) : s),
      0,
    )
    return { raisedByMe, availWithdraw, totalBacked, availRefund }
  }, [myCampaigns, myBackings, now])

  if (!publicKey) {
    return (
      <div className="page" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="card card--pad" style={{ textAlign: 'center', maxWidth: 420 }}>
          <div className="kicker" style={{ justifyContent: 'center' }}>
            {t('dash.kicker')}
          </div>
          <h2 className="section__title" style={{ fontSize: 24, margin: '0 0 16px' }}>
            {t('dash.title')}
          </h2>
          <p className="muted" style={{ marginBottom: 24 }}>
            {t('dash.connect')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <WalletMultiButton />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="container">
        <div className="section__head" style={{ marginBottom: 32 }}>
          <div>
            <div className="kicker">{t('dash.kicker')}</div>
            <h1 className="section__title">{t('dash.title')}</h1>
          </div>
          <SeedButton />
        </div>

        {error && (
          <div className="notice notice--danger" style={{ marginBottom: 24, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <AlertCircle size={18} />
              <span>{t('explore.loadError')}</span>
            </div>
            <button type="button" className="btn btn--sm" onClick={() => refresh()}>
              <RefreshCw size={14} />
              {t('explore.retry')}
            </button>
          </div>
        )}

        <div className="dash-stats">
          <div className="card stat">
            <div className="stat__value">
              <CountUp value={dashStats.raisedByMe} format={(n) => fmtSol(Math.round(n))} />
              <small>SOL</small>
            </div>
            <div className="stat__label">{t('dash.raisedByMe')}</div>
          </div>
          <div className="card stat">
            <div className="stat__value">
              <CountUp value={dashStats.totalBacked} format={(n) => fmtSol(Math.round(n))} />
              <small>SOL</small>
            </div>
            <div className="stat__label">{t('dash.totalBacked')}</div>
          </div>
          <div className="card stat">
            <div className="stat__value" style={{ color: dashStats.availWithdraw > 0 ? 'var(--mint)' : undefined }}>
              <CountUp value={dashStats.availWithdraw} format={(n) => fmtSol(Math.round(n))} />
              <small>SOL</small>
            </div>
            <div className="stat__label">{t('dash.withdrawable')}</div>
          </div>
          <div className="card stat">
            <div className="stat__value" style={{ color: dashStats.availRefund > 0 ? 'var(--amber)' : undefined }}>
              <CountUp value={dashStats.availRefund} format={(n) => fmtSol(Math.round(n))} />
              <small>SOL</small>
            </div>
            <div className="stat__label">{t('dash.refundable')}</div>
          </div>
        </div>

        <section style={{ marginBottom: 56 }}>
          <h2 className="section__title" style={{ fontSize: 24, marginBottom: 20 }}>
            {t('dash.myCampaigns')}
          </h2>

          {loading ? (
            <div className="muted">{t('campaign.loading')}</div>
          ) : myCampaigns.length > 0 ? (
            <div className="grid-campaigns">
              {myCampaigns.map((c) => (
                <CampaignCard key={c.key} campaign={c} />
              ))}
            </div>
          ) : (
            <div className="card empty">
              <p>{t('dash.emptyCampaigns')}</p>
              <Link to="/create" className="btn btn--primary">
                {t('nav.create')}
              </Link>
            </div>
          )}
        </section>

        <section>
          <h2 className="section__title" style={{ fontSize: 24, marginBottom: 20 }}>
            {t('dash.myBackings')}
          </h2>

          {loading ? (
            <div className="muted">{t('campaign.loading')}</div>
          ) : myBackings.length > 0 ? (
            <div className="grid-campaigns">
              {myBackings.map(({ campaign }) => (
                <CampaignCard key={campaign.key} campaign={campaign} />
              ))}
            </div>
          ) : (
            <div className="card empty">
              <p>{t('dash.emptyBackings')}</p>
              <Link to="/" className="btn btn--ghost">
                {t('hero.ctaExplore')}
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
