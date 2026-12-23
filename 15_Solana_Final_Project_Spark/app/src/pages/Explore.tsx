import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Calculator, CheckCircle2, Coins, RefreshCw, Search, ShieldAlert, ShieldCheck, Sparkles, Unlock, Zap } from 'lucide-react'
import { useSpark } from '../state/spark'
import { useI18n, type TKey } from '../lib/i18n'
import { CATEGORIES, fmtSol, progressOf, statusOf } from '../lib/spark'
import { useNow } from '../lib/time'
import { useScrollReveal } from '../lib/useReveal'
import { onSpotlightLeave, onSpotlightMove } from '../lib/spotlight'
import { CampaignCard } from '../components/CampaignCard'
import { CountUp } from '../components/CountUp'
import { useWorld } from '../components/SparkWorld'

type StatusFilter = 'all' | 'live' | 'funded' | 'ended'
type SortMode = 'trending' | 'newest' | 'ending' | 'most'

export default function Explore() {
  const { t, lang } = useI18n()
  const { campaigns, contributions, loading, error, refresh } = useSpark()
  const { setScene } = useWorld()
  const now = useNow(15_000)

  const [catFilter, setCatFilter] = useState(-1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortMode, setSortMode] = useState<SortMode>('trending')
  const [zone, setZone] = useState<0 | 1 | 2>(0)

  const heroRef = useRef<HTMLElement | null>(null)
  const howRef = useRef<HTMLElement | null>(null)
  const exploreRef = useRef<HTMLElement | null>(null)

  useScrollReveal(campaigns.length)

  // Morph the 3D living WebGL world smoothly as the visitor scrolls through Explore (with hysteresis).
  useEffect(() => {
    let lastZone: 0 | 1 | 2 = 0
    const onScroll = () => {
      if (window.scrollY < 100) {
        lastZone = 0
        setScene('start', 0)
        setZone(0)
        return
      }
      const mid = window.innerHeight * 0.48
      const expTop = exploreRef.current?.getBoundingClientRect().top ?? 9999
      const howTop = howRef.current?.getBoundingClientRect().top ?? 9999
      const pad = 60
      let next: 0 | 1 | 2 = lastZone
      if (expTop < mid - (lastZone === 2 ? -pad : pad)) next = 2
      else if (howTop < mid - (lastZone === 1 ? -pad : pad)) next = 1
      else next = 0
      if (next !== lastZone) {
        lastZone = next
        setZone(next)
        if (next === 2) setScene('live', 0.44)
        else if (next === 1) setScene('vault', 0.26)
        else setScene('start', 0)
      }
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [setScene])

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
      const score = (c: (typeof campaigns)[number]) => c.donorsCount * 10 + progressOf(c) * 20
      return score(b) - score(a) || b.createdAt - a.createdAt
    })
  }, [campaigns, catFilter, search, statusFilter, sortMode, now])

  return (
    <div className="page" style={{ paddingTop: 12 }}>
      <div className="container">
        <section ref={heroRef} className="hero">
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
                  <Sparkles size={17} />
                  {t('hero.ctaCreate')}
                </Link>
                <a href="#explore" className="btn btn--ghost btn--lg">
                  {t('hero.ctaExplore')}
                </a>
              </div>

              <div className="hero__points">
                <span>
                  <CheckCircle2 size={15} />
                  {t('hero.p1')}
                </span>
                <span>
                  <Zap size={15} />
                  {t('hero.p2')}
                </span>
                <span>
                  <ShieldCheck size={15} />
                  {t('hero.p3')}
                </span>
              </div>

              <dl className="hero__figs">
                <div>
                  <dt>
                    <CountUp value={stats.totalRaised} format={(n) => fmtSol(Math.round(n))} />
                    <small>SOL</small>
                  </dt>
                  <dd>{t('stats.raised')}</dd>
                </div>
                <div>
                  <dt>
                    <CountUp value={stats.count} />
                  </dt>
                  <dd>{t('stats.campaigns')}</dd>
                </div>
                <div>
                  <dt>
                    <CountUp value={stats.uniqueBackers} />
                  </dt>
                  <dd>{t('stats.backers')}</dd>
                </div>
                <div>
                  <dt>
                    <CountUp value={stats.rate} />%
                  </dt>
                  <dd>{t('stats.success')}</dd>
                </div>
              </dl>
            </div>

            {/* Right half stays open so the ray-traced 3D Escrow Crystal glows cleanly */}
            <div className="hero__stage-note">
              <span className="dot" style={{ color: 'var(--mint)' }} />
              <span>
                seeds = <b>["campaign", creator, id]</b> · private key: none
              </span>
            </div>
          </div>
        </section>

        <section ref={howRef} className="section" style={{ paddingTop: 48, paddingBottom: 48 }}>
          <div className="section__head" style={{ marginBottom: 28 }}>
            <div>
              <div className="kicker reveal">{t('how.kicker')}</div>
              <h2 className="section__title reveal reveal--title" style={{ ['--d' as string]: '0.08s' }}>
                {t('how.title')}
              </h2>
            </div>
          </div>
          <div className="steps">
            <div
              className="card step spotlight-card reveal"
              style={{ ['--d' as string]: '0.06s' }}
              onMouseMove={(e) => onSpotlightMove(e, 3.2)}
              onMouseLeave={onSpotlightLeave}
            >
              <div className="step__num">01</div>
              <div className="step__icon">
                <Calculator size={22} />
              </div>
              <h3>{t('how.s1t')}</h3>
              <p>{t('how.s1d')}</p>
            </div>
            <div
              className="card step spotlight-card reveal"
              style={{ ['--d' as string]: '0.14s' }}
              onMouseMove={(e) => onSpotlightMove(e, 3.2)}
              onMouseLeave={onSpotlightLeave}
            >
              <div className="step__num">02</div>
              <div className="step__icon">
                <Coins size={22} />
              </div>
              <h3>{t('how.s2t')}</h3>
              <p>{t('how.s2d')}</p>
            </div>
            <div
              className="card step step--ok spotlight-card reveal"
              style={{ ['--d' as string]: '0.22s' }}
              onMouseMove={(e) => onSpotlightMove(e, 3.2)}
              onMouseLeave={onSpotlightLeave}
            >
              <div className="step__num">03</div>
              <div className="step__icon">
                <Unlock size={22} />
              </div>
              <h3>{t('how.s3t')}</h3>
              <p>{t('how.s3d')}</p>
            </div>
            <div
              className="card step step--refund spotlight-card reveal"
              style={{ ['--d' as string]: '0.30s' }}
              onMouseMove={(e) => onSpotlightMove(e, 3.2)}
              onMouseLeave={onSpotlightLeave}
            >
              <div className="step__num">04</div>
              <div className="step__icon">
                <ShieldAlert size={22} />
              </div>
              <h3>{t('how.s4t')}</h3>
              <p>{t('how.s4d')}</p>
            </div>
          </div>
        </section>

        <section ref={exploreRef} id="explore" className="section">
          <div className="section__head">
            <div>
              <div className="kicker reveal">{t('explore.kicker')}</div>
              <h2 className="section__title reveal reveal--title" style={{ ['--d' as string]: '0.08s' }}>
                {t('explore.title')}
              </h2>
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

      {/* Minimalist floating 3D scene scroll-indicator rail */}
      <aside className="scene-rail" aria-label="3D Scenes">
        {[
          { id: 0 as const, label: lang === 'ru' ? 'Кристалл' : 'Crystal', el: heroRef },
          { id: 1 as const, label: lang === 'ru' ? 'PDA-сейф' : 'PDA Vault', el: howRef },
          { id: 2 as const, label: lang === 'ru' ? 'Кампании' : 'Campaigns', el: exploreRef },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            className={`scene-rail__dot ${zone === item.id ? 'active' : ''}`}
            onClick={() => item.el.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            aria-label={item.label}
          >
            <span>{item.label}</span>
          </button>
        ))}
      </aside>
    </div>
  )
}
