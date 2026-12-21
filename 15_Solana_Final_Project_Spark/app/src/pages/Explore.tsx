import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Calculator, CheckCircle2, Coins, RefreshCw, Search, ShieldAlert, ShieldCheck, Sparkles, Unlock, Zap } from 'lucide-react'
import { useSpark } from '../state/spark'
import { useI18n, type TKey } from '../lib/i18n'
import { CATEGORIES, fmtSol, progressOf, statusOf } from '../lib/spark'
import { useNow } from '../lib/time'
import { CampaignCard } from '../components/CampaignCard'

type StatusFilter = 'all' | 'live' | 'funded' | 'ended'
type SortMode = 'trending' | 'newest' | 'ending' | 'most'

export default function Explore() {
  const { t } = useI18n()
  const { campaigns, contributions, loading, error, refresh } = useSpark()
  const now = useNow(15_000)

  const [catFilter, setCatFilter] = useState(-1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('trending')

  const stats = useMemo(() => {
    const totalRaised = campaigns.reduce((sum, c) => sum + c.raised, 0)
    const uniqueBackers = new Set(contributions.map((k) => k.donor.toBase58())).size
    const finished = campaigns.filter((c) => {
      const st = statusOf(c, now)
      return st === 'successful' || st === 'completed' || st === 'failed' || st === 'cancelled' || st === 'frozen'
    })
    const succeeded = campaigns.filter((c) => {
      const st = statusOf(c, now)
      return st === 'funded' || st === 'successful' || st === 'completed'
    }).length
    const denom = Math.max(finished.length, succeeded)
    const rate = denom > 0 ? Math.round((succeeded / denom) * 100) : 0
    return { totalRaised, count: campaigns.length, uniqueBackers, rate }
  }, [campaigns, contributions, now])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = campaigns.filter((c) => {
      if (catFilter !== -1 && c.category !== catFilter) return false
      if (q && !c.title.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false

      const st = statusOf(c, now)
      if (statusFilter === 'live' && st !== 'live') return false
      if (statusFilter === 'funded' && st !== 'funded' && st !== 'successful' && st !== 'completed') return false
      if (statusFilter === 'ended' && st !== 'successful' && st !== 'completed' && st !== 'failed' && st !== 'cancelled' && st !== 'frozen')
        return false
      return true
    })

    return list.sort((a, b) => {
      if (sortMode === 'newest') return b.createdAt - a.createdAt
      if (sortMode === 'most') return b.raised - a.raised
      if (sortMode === 'ending') {
        const aEnd = statusOf(a, now) === 'live' || statusOf(a, now) === 'funded' ? a.deadline : Number.MAX_SAFE_INTEGER
        const bEnd = statusOf(b, now) === 'live' || statusOf(b, now) === 'funded' ? b.deadline : Number.MAX_SAFE_INTEGER
        return aEnd - bEnd
      }
      // trending: combine backers + progress + recency
      const score = (c: (typeof campaigns)[number]) => c.donorsCount * 10 + progressOf(c) * 20
      return score(b) - score(a) || b.createdAt - a.createdAt
    })
  }, [campaigns, catFilter, search, statusFilter, sortMode, now])

  return (
    <div className="page">
      <div className="container">
        <section className="hero">
          <div className="hero__grid">
            <div>
              <div className="hero__badge">
                <span className="dot" />
                {t('hero.badge')}
              </div>
              <h1 className="hero__title">
                {t('hero.title1')}
                <span className="gradient-text">{t('hero.title2')}</span>
              </h1>
              <p className="hero__subtitle">{t('hero.subtitle')}</p>

              <div className="hero__ctas">
                <Link to="/create" className="btn btn--primary btn--lg">
                  <Sparkles size={18} />
                  {t('hero.ctaCreate')}
                </Link>
                <a href="#explore" className="btn btn--ghost btn--lg">
                  {t('hero.ctaExplore')}
                </a>
              </div>

              <div className="hero__points">
                <span>
                  <CheckCircle2 size={16} />
                  {t('hero.p1')}
                </span>
                <span>
                  <Zap size={16} />
                  {t('hero.p2')}
                </span>
                <span>
                  <ShieldCheck size={16} />
                  {t('hero.p3')}
                </span>
              </div>
            </div>

            <div className="stats" style={{ marginTop: 0, gridTemplateColumns: 'repeat(2, 1fr)' }}>
              <div className="card stat">
                <div className="stat__value gradient-text">
                  {fmtSol(stats.totalRaised)}
                  <small>SOL</small>
                </div>
                <div className="stat__label">{t('stats.raised')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value gradient-text">{stats.count}</div>
                <div className="stat__label">{t('stats.campaigns')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value gradient-text">{stats.uniqueBackers}</div>
                <div className="stat__label">{t('stats.backers')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value gradient-text">{stats.rate}%</div>
                <div className="stat__label">{t('stats.success')}</div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" style={{ paddingTop: 28, paddingBottom: 28 }}>
          <div className="section__head" style={{ marginBottom: 24 }}>
            <div>
              <div className="kicker">{t('how.kicker')}</div>
              <h2 className="section__title">{t('how.title')}</h2>
            </div>
          </div>
          <div className="steps">
            <div className="card step">
              <div className="step__num">01</div>
              <div className="step__icon">
                <Calculator size={22} />
              </div>
              <h3>{t('how.s1t')}</h3>
              <p>{t('how.s1d')}</p>
            </div>
            <div className="card step">
              <div className="step__num">02</div>
              <div className="step__icon">
                <Coins size={22} />
              </div>
              <h3>{t('how.s2t')}</h3>
              <p>{t('how.s2d')}</p>
            </div>
            <div className="card step step--ok">
              <div className="step__num">03</div>
              <div className="step__icon">
                <Unlock size={22} />
              </div>
              <h3>{t('how.s3t')}</h3>
              <p>{t('how.s3d')}</p>
            </div>
            <div className="card step step--refund">
              <div className="step__num">04</div>
              <div className="step__icon">
                <ShieldAlert size={22} />
              </div>
              <h3>{t('how.s4t')}</h3>
              <p>{t('how.s4d')}</p>
            </div>
          </div>
        </section>

        <section id="explore" className="section">
          <div className="section__head">
            <div>
              <div className="kicker">{t('explore.kicker')}</div>
              <h2 className="section__title">{t('explore.title')}</h2>
            </div>

            <div className="search">
              <Search size={18} />
              <input
                type="text"
                className="input"
                placeholder={t('explore.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="toolbar">
            <div className="segmented">
              <button type="button" className={statusFilter === 'all' ? 'active' : ''} onClick={() => setStatusFilter('all')}>
                {t('filter.all')}
              </button>
              <button type="button" className={statusFilter === 'live' ? 'active' : ''} onClick={() => setStatusFilter('live')}>
                {t('filter.live')}
              </button>
              <button type="button" className={statusFilter === 'funded' ? 'active' : ''} onClick={() => setStatusFilter('funded')}>
                {t('filter.funded')}
              </button>
              <button type="button" className={statusFilter === 'ended' ? 'active' : ''} onClick={() => setStatusFilter('ended')}>
                {t('filter.ended')}
              </button>
            </div>

            <div className="toolbar__spacer" />

            <select className="select" value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
              <option value="trending">{t('explore.sort.trending')}</option>
              <option value="newest">{t('explore.sort.newest')}</option>
              <option value="ending">{t('explore.sort.ending')}</option>
              <option value="most">{t('explore.sort.most')}</option>
            </select>
          </div>

          <div className="chips" style={{ marginBottom: 24 }}>
            <button type="button" className={`chip ${catFilter === -1 ? 'chip--active' : ''}`} onClick={() => setCatFilter(-1)}>
              {t('cat.all')}
            </button>
            {CATEGORIES.map((c) => {
              const Icon = c.icon
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${catFilter === c.id ? 'chip--active' : ''}`}
                  onClick={() => setCatFilter(c.id)}
                >
                  <Icon size={15} />
                  {t(`cat.${c.id}` as TKey)}
                </button>
              )
            })}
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

          {loading ? (
            <div className="grid-campaigns">
              {[0, 1, 2].map((i) => (
                <div key={i} className="card" style={{ height: 340, padding: 16 }}>
                  <div className="skeleton" style={{ height: 170, marginBottom: 16 }} />
                  <div className="skeleton" style={{ height: 22, width: '70%', marginBottom: 10 }} />
                  <div className="skeleton" style={{ height: 14, width: '90%', marginBottom: 20 }} />
                  <div className="skeleton" style={{ height: 10, width: '100%' }} />
                </div>
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid-campaigns">
              {filtered.map((c) => (
                <CampaignCard key={c.key} campaign={c} />
              ))}
            </div>
          ) : (
            <div className="card empty">
              <h3>{search || catFilter !== -1 || statusFilter !== 'all' ? t('explore.empty') : t('explore.emptyAll')}</h3>
              {!search && catFilter === -1 && statusFilter === 'all' && (
                <div style={{ marginTop: 16 }}>
                  <Link to="/create" className="btn btn--primary">
                    {t('hero.ctaCreate')}
                  </Link>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
