import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { AlertTriangle, ExternalLink, Flame, Landmark, Menu, Wallet, X } from 'lucide-react'

import { useI18n } from './lib/i18n'
import { PROGRAM_ID, explorerUrl, fmtSol, shortAddr } from './lib/spark'
import { useSpark } from './state/spark'
import Explore from './pages/Explore'
import CreateCampaign from './pages/CreateCampaign'
import CampaignDetails from './pages/CampaignDetails'
import Dashboard from './pages/Dashboard'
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
  const [menuOpen, setMenuOpen] = useState(false)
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
    <div className="layout">
      <div className="aurora">
        <div className="aurora__blob aurora__blob--1"></div>
        <div className="aurora__blob aurora__blob--2"></div>
        <div className="aurora__blob aurora__blob--3"></div>
        <div className="aurora__grid"></div>
      </div>

      <nav className={`nav ${scrolled ? 'nav--scrolled' : ''}`}>
        <div className="container nav__inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            <Flame className="brand__logo" size={28} color="var(--violet)" />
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
            <NavLink to="/admin" className="nav__link" onClick={() => setMenuOpen(false)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Landmark size={14} />
              {t('nav.admin')}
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
          <div className="brand" style={{ fontSize: 16 }}>
            <Flame size={20} color="var(--violet)" />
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
        <Route path="/admin" element={<Admin />} />
        <Route path="/campaign/:id" element={<CampaignDetails />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}

export default App
