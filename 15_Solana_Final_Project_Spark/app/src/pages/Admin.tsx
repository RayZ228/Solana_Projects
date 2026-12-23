import { useMemo, useState } from 'react'
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { BN } from '@coral-xyz/anchor'
import {
  ArrowUpRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Landmark,
  Plus,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react'
import { useActivity, useSpark } from '../state/spark'
import { useSparkActions } from '../state/actions'
import { useI18n } from '../lib/i18n'
import { DEFAULT_FEE_BPS, MAX_FEE_BPS, explorerUrl, fmtSol, shortAddr, treasuryPda } from '../lib/spark'
import { timeAgo } from '../lib/time'
import { CountUp } from '../components/CountUp'
import { useWorld } from '../components/SparkWorld'

type SplitRow = {
  id: number
  label: string
  address: string
  share: string
}

const FEE_PRESETS = [0, 1, 2.5, 5, 10]

function parsePubkey(raw: string): PublicKey | null {
  try {
    return new PublicKey(raw.trim())
  } catch {
    return null
  }
}

export default function Admin() {
  const { t } = useI18n()
  const { publicKey } = useWallet()
  const { treasury, loading } = useSpark()
  const { pulse } = useWorld()
  const { initTreasury, updateTreasury, distributeFees, transferAdmin } = useSparkActions()

  const tPda = useMemo(() => treasuryPda(), [])
  const { items: auditLog } = useActivity(tPda, 15)

  const [feePctInput, setFeePctInput] = useState<string>(() => String((treasury?.feeBps ?? DEFAULT_FEE_BPS) / 100))
  const [pausedInput, setPausedInput] = useState<boolean>(() => treasury?.paused ?? false)
  const [syncedKey, setSyncedKey] = useState<string>('')

  // Sync local form state once treasury loads/updates on-chain
  const treasurySyncSig = treasury ? `${treasury.feeBps}:${treasury.paused}` : ''
  if (treasury && treasurySyncSig !== syncedKey) {
    setSyncedKey(treasurySyncSig)
    setFeePctInput(String(treasury.feeBps / 100))
    setPausedInput(treasury.paused)
  }

  const [totalSol, setTotalSol] = useState('')
  const [rows, setRows] = useState<SplitRow[]>([
    { id: 1, label: 'Operations / Dev', address: '', share: '60' },
    { id: 2, label: 'Marketing / Reserve', address: '', share: '40' },
  ])
  const [nextRowId, setNextRowId] = useState(3)
  const [newAdminAddr, setNewAdminAddr] = useState('')
  const [distErr, setDistErr] = useState<string | null>(null)
  const [adminErr, setAdminErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isAdmin = !!(publicKey && treasury && treasury.admin.equals(publicKey))
  const availableLamports = treasury?.availableFees ?? 0
  const shareSum = rows.reduce((s, r) => s + (Number.isFinite(parseFloat(r.share)) ? parseFloat(r.share) : 0), 0)
  const parsedTotalSol = parseFloat(totalSol)
  const totalLamports =
    Number.isFinite(parsedTotalSol) && parsedTotalSol > 0 ? Math.round(parsedTotalSol * LAMPORTS_PER_SOL) : 0

  const addRow = () => {
    setRows((prev) => [...prev, { id: nextRowId, label: '', address: '', share: '0' }])
    setNextRowId((n) => n + 1)
  }

  const removeRow = (id: number) => {
    if (rows.length <= 1) return
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  const updateRow = (id: number, patch: Partial<SplitRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const handleInit = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      const sig = await initTreasury(DEFAULT_FEE_BPS)
      if (sig) pulse('#19f0a8', 1.2)
    } finally {
      setBusy(false)
    }
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    const pct = parseFloat(feePctInput)
    if (!Number.isFinite(pct) || pct < 0 || pct * 100 > MAX_FEE_BPS) return
    setBusy(true)
    try {
      const sig = await updateTreasury(Math.round(pct * 100), pausedInput)
      if (sig) pulse('#a66bff', 0.9)
    } finally {
      setBusy(false)
    }
  }

  const handleDistribute = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    setDistErr(null)

    if (totalLamports <= 0 || totalLamports > availableLamports) {
      setDistErr(t('admin.invalidAmt'))
      return
    }
    if (Math.abs(shareSum - 100) > 0.01) {
      setDistErr(t('admin.sumMustBe100', { sum: Math.round(shareSum * 100) / 100 }))
      return
    }

    const targets: { recipient: PublicKey; lamports: BN }[] = []
    let allocated = 0
    for (let i = 0; i < rows.length; i++) {
      const pk = parsePubkey(rows[i].address)
      if (!pk) {
        setDistErr(t('admin.invalidAddr', { n: i + 1 }))
        return
      }
      const share = parseFloat(rows[i].share)
      if (!Number.isFinite(share) || share <= 0) continue
      const isLast = i === rows.length - 1
      const part = isLast ? Math.max(0, totalLamports - allocated) : Math.floor((totalLamports * share) / 100)
      allocated += part
      if (part > 0) targets.push({ recipient: pk, lamports: new BN(part) })
    }

    if (targets.length === 0) {
      setDistErr(t('admin.invalidAmt'))
      return
    }

    setBusy(true)
    try {
      const sig = await distributeFees(targets)
      if (sig) {
        setTotalSol('')
        pulse('#19f0a8', 1.35)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleTransferAdmin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    setAdminErr(null)
    const pk = parsePubkey(newAdminAddr)
    if (!pk) {
      setAdminErr(t('err.InvalidAdmin'))
      return
    }
    if (!window.confirm(t('admin.confirmTransfer', { addr: shortAddr(pk, 6) }))) return
    setBusy(true)
    try {
      const sig = await transferAdmin(pk)
      if (sig) setNewAdminAddr('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="container">
        <div className="page-head">
          <div className="kicker">
            <Landmark size={13} />
            {t('admin.kicker')}
          </div>
          <h1>{t('admin.title')}</h1>
          <p>{t('admin.subtitle')}</p>
        </div>

        {loading && !treasury ? (
          <div className="card card--pad muted">{t('campaign.loading')}</div>
        ) : !treasury ? (
          <div className="card empty" style={{ maxWidth: 520, margin: '24px auto' }}>
            <div className="empty__icon">
              <Landmark size={28} />
            </div>
            <h3>{t('admin.notInit')}</h3>
            <p className="mono dim" style={{ fontSize: 12.5 }}>
              PDA: {tPda.toBase58()}
            </p>
            {!publicKey ? (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <WalletMultiButton />
              </div>
            ) : (
              <button type="button" className="btn btn--primary btn--lg" onClick={handleInit} disabled={busy}>
                <ShieldCheck size={18} />
                {t('admin.initBtn')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Status banner */}
            {isAdmin ? (
              <div className="notice notice--success" style={{ marginBottom: 24, alignItems: 'center' }}>
                <CheckCircle2 size={18} />
                <div>
                  <b>{t('admin.youAreAdmin')}</b> · <span className="mono">{shortAddr(treasury.admin, 6)}</span>
                </div>
              </div>
            ) : (
              <div className="notice notice--info" style={{ marginBottom: 24, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <ShieldAlert size={18} />
                  <span>{t('admin.readOnly', { admin: shortAddr(treasury.admin, 6) })}</span>
                </div>
                {!publicKey && <WalletMultiButton />}
              </div>
            )}

            {/* 4 KPI Cards */}
            <div className="dash-stats">
              <div className="card stat">
                <div className="stat__value" style={{ color: 'var(--mint)' }}>
                  <CountUp value={treasury.availableFees} format={(n) => fmtSol(Math.round(n), 4)} />
                  <small>SOL</small>
                </div>
                <div className="stat__label">{t('admin.available')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value gradient-text">
                  <CountUp value={treasury.totalCollected} format={(n) => fmtSol(Math.round(n), 4)} />
                  <small>SOL</small>
                </div>
                <div className="stat__label">{t('admin.collected')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value">
                  <CountUp value={treasury.totalWithdrawn} format={(n) => fmtSol(Math.round(n), 4)} />
                  <small>SOL</small>
                </div>
                <div className="stat__label">{t('admin.withdrawn')}</div>
              </div>
              <div className="card stat">
                <div className="stat__value" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span>{treasury.paused ? '0%' : `${treasury.feeBps / 100}%`}</span>
                  <span className={`badge ${treasury.paused ? 'badge--failed' : 'badge--live'}`}>
                    {treasury.paused ? t('admin.pausedBadge') : t('admin.activeBadge')}
                  </span>
                </div>
                <div className="stat__label">
                  {t('admin.feeRate')} · {treasury.payoutsCount} {t('admin.payouts')}
                </div>
              </div>
            </div>

            {/* On-chain identity strip */}
            <div className="kv" style={{ marginBottom: 28 }}>
              <div className="kv__row">
                <span>{t('admin.pda')}</span>
                <a href={explorerUrl('address', treasury.key)} target="_blank" rel="noreferrer" className="mono">
                  {treasury.key} <ExternalLink size={13} />
                </a>
              </div>
              <div className="kv__row">
                <span>{t('admin.owner')}</span>
                <a href={explorerUrl('address', treasury.admin.toBase58())} target="_blank" rel="noreferrer" className="mono">
                  {treasury.admin.toBase58()} <ExternalLink size={13} />
                </a>
              </div>
            </div>

            {/* Main 2-column Admin Controls */}
            <div className="admin-grid">
              {/* Left: Multi-Wallet Fee Distribution */}
              <form onSubmit={handleDistribute} className="card card--pad field" style={{ gap: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Coins size={20} color="var(--mint)" />
                  <h2 style={{ fontSize: 20 }}>{t('admin.distTitle')}</h2>
                </div>
                <p className="muted" style={{ fontSize: 13.5 }}>
                  {t('admin.distHint')}
                </p>

                <div className="field">
                  <label className="label">
                    <span>{t('admin.amountTotal')}</span>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      style={{ height: 24, padding: '0 8px', fontSize: 12 }}
                      onClick={() => setTotalSol(String(availableLamports / LAMPORTS_PER_SOL))}
                      disabled={!isAdmin || busy || availableLamports <= 0}
                    >
                      {t('admin.useMax')} ({fmtSol(availableLamports, 4)} SOL)
                    </button>
                  </label>
                  <div className="input-group">
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      className="input"
                      value={totalSol}
                      onChange={(e) => setTotalSol(e.target.value)}
                      placeholder={fmtSol(availableLamports, 4)}
                      disabled={!isAdmin || busy}
                    />
                    <span className="input-group__suffix">SOL</span>
                  </div>
                </div>

                <div className="field" style={{ gap: 10 }}>
                  {rows.map((r, idx) => {
                    const shareNum = Number.isFinite(parseFloat(r.share)) ? parseFloat(r.share) : 0
                    const estLamports = Math.floor((totalLamports * shareNum) / 100)
                    return (
                      <div key={r.id} className="split-row">
                        <div className="split-row__top">
                          <input
                            type="text"
                            className="input"
                            style={{ padding: '8px 10px', fontSize: 13 }}
                            value={r.label}
                            onChange={(e) => updateRow(r.id, { label: e.target.value })}
                            placeholder={t('admin.labelPh')}
                            disabled={!isAdmin || busy}
                          />
                          <div className="input-group" style={{ width: 96 }}>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              className="input"
                              style={{ padding: '8px 28px 8px 10px', fontSize: 13 }}
                              value={r.share}
                              onChange={(e) => updateRow(r.id, { share: e.target.value })}
                              disabled={!isAdmin || busy}
                            />
                            <span className="input-group__suffix" style={{ right: 8 }}>
                              %
                            </span>
                          </div>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              className="btn btn--ghost btn--icon"
                              style={{ height: 36, width: 36 }}
                              onClick={() => removeRow(r.id)}
                              disabled={!isAdmin || busy}
                              aria-label="Remove wallet"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <input
                            type="text"
                            className="input mono"
                            style={{ padding: '8px 10px', fontSize: 12.5 }}
                            value={r.address}
                            onChange={(e) => updateRow(r.id, { address: e.target.value })}
                            placeholder={t('admin.recipientPh')}
                            disabled={!isAdmin || busy}
                          />
                          {publicKey && idx === 0 && (
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => updateRow(r.id, { address: publicKey.toBase58() })}
                              disabled={!isAdmin || busy}
                            >
                              {t('admin.useMyWallet')}
                            </button>
                          )}
                        </div>

                        {totalLamports > 0 && shareNum > 0 && (
                          <div className="hint mono" style={{ color: 'var(--mint)' }}>
                            → {fmtSol(estLamports, 4)} SOL
                          </div>
                        )}
                      </div>
                    )
                  })}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={addRow} disabled={!isAdmin || busy || rows.length >= 6}>
                      <Plus size={14} />
                      {t('admin.addRecipient')}
                    </button>
                    <span className="mono" style={{ fontSize: 12.5, color: Math.abs(shareSum - 100) <= 0.01 ? 'var(--mint)' : 'var(--amber)' }}>
                      Σ = {Math.round(shareSum * 100) / 100}%
                    </span>
                  </div>
                </div>

                {distErr && <div className="error-text">{distErr}</div>}

                <button
                  type="submit"
                  className="btn btn--success btn--lg btn--block"
                  disabled={!isAdmin || busy || availableLamports <= 0}
                >
                  <Send size={16} />
                  {t('admin.distributeBtn', {
                    amount: fmtSol(totalLamports, 4),
                    n: rows.filter((r) => parseFloat(r.share) > 0).length || rows.length,
                  })}
                </button>
              </form>

              {/* Right: Fee Policy + Transfer Admin */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <form onSubmit={handleSaveConfig} className="card card--pad field" style={{ gap: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Settings size={20} color="var(--violet)" />
                    <h2 style={{ fontSize: 20 }}>{t('admin.configTitle')}</h2>
                  </div>
                  <p className="muted" style={{ fontSize: 13.5 }}>
                    {t('admin.configHint')}
                  </p>

                  <div className="quick" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                    {FEE_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={parseFloat(feePctInput) === p ? 'active' : ''}
                        onClick={() => setFeePctInput(String(p))}
                        disabled={!isAdmin || busy}
                      >
                        {p}%
                      </button>
                    ))}
                  </div>

                  <div className="field">
                    <label className="label">{t('admin.feeLabel')}</label>
                    <div className="input-group">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        className="input"
                        value={feePctInput}
                        onChange={(e) => setFeePctInput(e.target.value)}
                        disabled={!isAdmin || busy}
                      />
                      <span className="input-group__suffix">%</span>
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: isAdmin ? 'pointer' : 'not-allowed' }}>
                    <input
                      type="checkbox"
                      checked={pausedInput}
                      onChange={(e) => setPausedInput(e.target.checked)}
                      disabled={!isAdmin || busy}
                    />
                    <span>{t('admin.pauseLabel')}</span>
                  </label>

                  <button type="submit" className="btn btn--primary btn--block" disabled={!isAdmin || busy}>
                    {t('admin.saveConfig')}
                  </button>
                </form>

                <form onSubmit={handleTransferAdmin} className="card card--pad field" style={{ gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <UserCog size={20} color="var(--amber)" />
                    <h3 style={{ fontSize: 17 }}>{t('admin.transferTitle')}</h3>
                  </div>
                  <p className="muted" style={{ fontSize: 13 }}>
                    {t('admin.transferHint')}
                  </p>
                  <input
                    type="text"
                    className="input mono"
                    value={newAdminAddr}
                    onChange={(e) => setNewAdminAddr(e.target.value)}
                    placeholder={t('admin.recipientPh')}
                    disabled={!isAdmin || busy}
                  />
                  {adminErr && <div className="error-text">{adminErr}</div>}
                  <button type="submit" className="btn btn--danger btn--block" disabled={!isAdmin || busy || !newAdminAddr.trim()}>
                    {t('admin.transferBtn')}
                  </button>
                </form>
              </div>
            </div>

            {/* On-chain Audit Log */}
            <section style={{ marginTop: 40 }}>
              <h2 className="section__title" style={{ fontSize: 22, marginBottom: 16 }}>
                {t('admin.auditTitle')}
              </h2>
              {auditLog.length > 0 ? (
                <div className="card card--pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {auditLog.map((ev) => {
                    let label: string = ev.kind
                    if (ev.kind === 'feeCollected')
                      label = t('admin.evCollected', { amount: fmtSol(ev.amount ?? 0, 4), m: (ev.milestone ?? 0) + 1 })
                    else if (ev.kind === 'feeWithdrawn')
                      label = t('admin.evWithdrawn', {
                        amount: fmtSol(ev.amount ?? 0, 4),
                        to: ev.recipient ? shortAddr(ev.recipient, 5) : '—',
                      })
                    else if (ev.kind === 'treasuryUpdated')
                      label = t('admin.evUpdated', { pct: (ev.feeBps ?? 0) / 100 })
                    else if (ev.kind === 'adminTransferred')
                      label = t('admin.evAdmin', { to: ev.recipient ? shortAddr(ev.recipient, 5) : '—' })

                    return (
                      <div key={ev.id} className="audit-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className={`badge ${ev.kind === 'feeWithdrawn' ? 'badge--funded' : 'badge--live'}`}>
                            {ev.kind === 'feeWithdrawn' ? 'OUT' : ev.kind === 'feeCollected' ? 'IN' : 'CFG'}
                          </span>
                          <span style={{ fontSize: 14 }}>{label}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12.5 }} className="dim">
                          <span>{timeAgo(ev.time, t)}</span>
                          <a href={explorerUrl('tx', ev.signature)} target="_blank" rel="noreferrer" className="mono">
                            {shortAddr(ev.signature, 4)} <ArrowUpRight size={12} />
                          </a>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="card empty">
                  <p>{t('admin.auditEmpty')}</p>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
