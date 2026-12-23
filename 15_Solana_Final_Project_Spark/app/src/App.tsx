import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { AlertTriangle, ExternalLink, Landmark, Menu, Pause, Play, Shield, Sparkles, Wallet, X } from 'lucide-react'

import { useI18n } from './lib/i18n'
import { PROGRAM_ID, explorerUrl, fmtSol, shortAddr } from './lib/spark'
import { useSpark } from './state/spark'
import { SparkLogo } from './components/SparkLogo'
import { useWorld } from './components/SparkWorld'
import Explore from './pages/Explore'
import CreateCampaign from './pages/CreateCampaign'
import CampaignDetails from './pages/CampaignDetails'
import Dashboard from './pages/Dashboard'
import Security from './pages/Security'
import Admin from './pages/Admin'

function NotFound() {
  const { t } = useI18n()
  return (
    <div className="page">
      <div className="container">
        <div className="card empty" style={{ maxWidth: 480, margin: '40px auto' }}>
          <div className="empty__icon">
            <AlertTriangle size={28} />
          </div>
          <h3>{t('notFound.title')}</h3>
          <p>{t('notFound.desc')}</p>
          <Link to="/" className="btn btn--primary">
            {t('notFound.home')}
          </Link>
        </div>
      </div>
    </div>
  )
}

function Layout({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n()
  const { connection } = useConnection()
  const { publicKey } = useWallet()
  const { programDeployed, treasury, version } = useSpark()
  const { ready: worldReady, paused: worldPaused, introOpen, freezeOpen, togglePause, replayIntro } = useWorld()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const openIntro = () => {
    setMenuOpen(false)
    if (pathname !== '/') navigate('/')
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    replayIntro()
  }
  const [scrolled, setScrolled] = useState(false)
  const [balanceLamports, setBalanceLamports] = useState<number | null>(null)

  const isAdmin = !!(publicKey && treasury && treasury.admin.equals(publicKey))

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!publicKey) {
      setBalanceLamports(null)
      return
    }
    let cancelled = false
    connection
      .getBalance(publicKey, 'confirmed')
      .then((b) => !cancelled && setBalanceLamports(b))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [connection, publicKey, version])

  return (
    <div className={`layout ${introOpen || freezeOpen ? 'layout--cine' : ''}`}>
      <nav className={`nav ${scrolled ? 'nav--scrolled' : ''}`}>
        <div className="container nav__inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            <SparkLogo className="brand__logo" size={30} />
            <span>Spark</span>
          </Link>

          <div className={`nav__links ${menuOpen ? 'open' : ''}`}>
            <NavLink to="/" end className="nav__link" onClick={() => setMenuOpen(false)}>
              {t('nav.explore')}
            </NavLink>
            <NavLink to="/create" className="nav__link" onClick={() => setMenuOpen(false)}>
              {t('nav.create')}
            </NavLink>
            <NavLink to="/dashboard" className="nav__link" onClick={() => setMenuOpen(false)}>
              {t('nav.dashboard')}
            </NavLink>
            <NavLink to="/security" className="nav__link" onClick={() => setMenuOpen(false)}>
              <Shield size={14} style={{ flexShrink: 0 }} />
              <span>{t('nav.security')}</span>
            </NavLink>
            <NavLink to="/admin" className="nav__link" onClick={() => setMenuOpen(false)}>
              <Landmark size={14} style={{ flexShrink: 0 }} />
              <span>{t('nav.admin')}</span>
              {isAdmin && <span className="dot" style={{ color: 'var(--mint)' }} />}
            </NavLink>
          </div>

          <div className="nav__right">
            <span className="net-pill">
              <span className="dot" />
              {t('wallet.network')}
            </span>
            {publicKey && balanceLamports !== null && (
              <a
                href="https://faucet.solana.com"
                target="_blank"
                rel="noreferrer"
                className="wallet-bal mono"
                title={t('wallet.faucet')}
              >
                <Wallet size={13} />
                {fmtSol(balanceLamports, 3)} SOL
              </a>
            )}
            {worldReady && (
              <>
                <button
                  type="button"
                  className="gl-toggle"
                  onClick={openIntro}
                  title={lang === 'ru' ? 'Повторить 3D-интро' : 'Replay 3D Intro'}
                  aria-label={lang === 'ru' ? 'Повторить 3D-интро' : 'Replay 3D Intro'}
                >
                  <Sparkles size={14} />
                </button>
                <button
                  type="button"
                  className={`gl-toggle ${!worldPaused ? 'gl-toggle--active' : ''}`}
                  onClick={togglePause}
                  title={worldPaused ? 'Resume 3D animation' : 'Pause 3D animation'}
                  aria-label={worldPaused ? 'Resume 3D animation' : 'Pause 3D animation'}
                >
                  {worldPaused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              </>
            )}
            <div className="lang-toggle">
              <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
                EN
              </button>
              <button type="button" className={lang === 'ru' ? 'active' : ''} onClick={() => setLang('ru')}>
                RU
              </button>
            </div>
            <WalletMultiButton />
            <button
              type="button"
              className="btn btn--ghost btn--icon nav__burger"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </nav>

      {programDeployed === false && (
        <div className="container" style={{ marginTop: 12 }}>
          <div className="notice notice--warn">
            <AlertTriangle size={18} />
            <div>{t('banner.notDeployed', { id: shortAddr(PROGRAM_ID, 6) })}</div>
          </div>
        </div>
      )}

      <main className="main">{children}</main>

      <footer className="footer">
        <div className="container footer__inner">
          <div className="brand" style={{ fontSize: 17 }}>
            <SparkLogo size={20} />
            <span>Spark</span>
          </div>
          <p>{t('footer.tagline')}</p>
          <div className="footer__links">
            <span>{t('footer.devnet')}</span>
            <a href={explorerUrl('address', PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
              {t('footer.program')} <ExternalLink size={13} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Explore />} />
        <Route path="/create" element={<CreateCampaign />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/security" element={<Security />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/campaign/:id" element={<CampaignDetails />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}

export default App
