import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { LAMPORTS_PER_SOL } from '@solana/web3.js'
import { Calculator, Check, ShieldCheck, Sparkles } from 'lucide-react'
import { useSparkActions } from '../state/actions'
import { useI18n, type TKey } from '../lib/i18n'
import { analyzeProject } from '../lib/analyzer'
import { CATEGORIES, LIMITS, MIN_GOAL_SOL, byteLen, fmtSol, nowSec, toLamports } from '../lib/spark'
import { fmtDate, fmtDuration } from '../lib/time'
import { useWorld } from '../components/SparkWorld'

const GOAL_STEPS = [0.1, 0.5, 1, 2, 3, 5, 10, 25, 50, 100, 250]
const DUR_STEPS = [300, 3600, 86400, 86400 * 7, 86400 * 30]

export default function CreateCampaign() {
  const { t, lang } = useI18n()
  const { createCampaign } = useSparkActions()
  const { publicKey } = useWallet()
  const { setTranches, pulse } = useWorld()
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [category, setCategory] = useState(0)
  const [img, setImg] = useState('')
  const [goal, setGoal] = useState('1')
  const [duration, setDuration] = useState(86400 * 7)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const titleLen = byteLen(title.trim())
  const descLen = byteLen(desc.trim())
  const imgLen = byteLen(img.trim())

  const plan = useMemo(() => {
    const parsed = parseFloat(goal)
    const sol = Number.isFinite(parsed) && parsed > 0 ? parsed : 1
    return analyzeProject(category, Math.round(sol * LAMPORTS_PER_SOL), duration, desc)
  }, [category, goal, duration, desc])

  // Live-slice the 3D crystal into 3 floating tranches whenever parameters change!
  useEffect(() => {
    setTranches(plan.tranche1Bps / 10_000, plan.tranche2Bps / 10_000)
  }, [plan.tranche1Bps, plan.tranche2Bps, setTranches])

  const parsedGoal = parseFloat(goal)
  const goalSliderIdx = useMemo(() => {
    if (!Number.isFinite(parsedGoal)) return 2
    let best = 0
    for (let i = 0; i < GOAL_STEPS.length; i++) {
      if (Math.abs(GOAL_STEPS[i] - parsedGoal) < Math.abs(GOAL_STEPS[best] - parsedGoal)) best = i
    }
    return best
  }, [parsedGoal])

  const durSliderIdx = Math.max(0, DUR_STEPS.indexOf(duration))

  const riskBadgeClass =
    plan.riskLevel === 'low' ? 'badge--live' : plan.riskLevel === 'medium' ? 'badge--funded' : 'badge--failed'

  const validate = () => {
    if (!title.trim() || titleLen > LIMITS.title) return t('create.errTitle')
    if (descLen > LIMITS.description) return t('create.errDesc')
    if (imgLen > LIMITS.imageUrl) return t('create.errUrl')
    const g = parseFloat(goal)
    if (!Number.isFinite(g) || g < MIN_GOAL_SOL) return t('create.errGoal')
    return null
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!publicKey) return
    const err = validate()
    if (err) {
      setError(err)
      return
    }
    setError(null)
    setBusy(true)

    try {
      const created = await createCampaign({
        title,
        description: desc,
        imageUrl: img,
        category,
        goal: toLamports(parseFloat(goal)),
        deadline: nowSec() + duration,
      })
      if (created) {
        pulse('#19f0a8', 1.2)
        navigate(`/campaign/${created.toBase58()}`)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="container">
        <div className="page-head">
          <div className="kicker">{t('create.kicker')}</div>
          <h1>{t('create.title')}</h1>
          <p>{t('create.subtitle')}</p>
        </div>

        <div className="create">
          <form onSubmit={submit} className="card form">
            <div className="field">
              <label className="label">
                <span>{t('create.fTitle')}</span>
                <span className={`counter ${titleLen > LIMITS.title ? 'over' : ''}`}>
                  {titleLen}/{LIMITS.title}
                </span>
              </label>
              <input
                type="text"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('create.fTitlePh')}
                required
                disabled={busy}
              />
            </div>

            <div className="field">
              <label className="label">
                <span>{t('create.fDesc')}</span>
                <span className={`counter ${descLen > LIMITS.description ? 'over' : ''}`}>
                  {descLen}/{LIMITS.description}
                </span>
              </label>
              <textarea
                className="textarea"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder={t('create.fDescPh')}
                disabled={busy}
              />
            </div>

            <div className="form__row">
              <div className="field">
                <label className="label">
                  <span>{t('create.fGoal')}</span>
                  <span className="mono" style={{ color: 'var(--mint)' }}>
                    {goal || '0'} SOL
                  </span>
                </label>
                <div className="input-group">
                  <input
                    type="number"
                    step="0.01"
                    min={MIN_GOAL_SOL}
                    className="input"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="1.0"
                    required
                    disabled={busy}
                  />
                  <span className="input-group__suffix">SOL</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={GOAL_STEPS.length - 1}
                  step={1}
                  value={goalSliderIdx}
                  style={{ ['--p' as string]: `${(goalSliderIdx / (GOAL_STEPS.length - 1)) * 100}%` }}
                  onChange={(e) => setGoal(String(GOAL_STEPS[Number(e.target.value)]))}
                  disabled={busy}
                  aria-label={t('create.fGoal')}
                />
              </div>

              <div className="field">
                <label className="label">
                  <span>{t('create.fDuration')}</span>
                  <span className="mono" style={{ color: 'var(--violet)' }}>
                    {fmtDuration(duration, t)}
                  </span>
                </label>
                <select
                  className="select"
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value, 10))}
                  disabled={busy}
                >
                  <option value={300}>{t('create.d5m')}</option>
                  <option value={3600}>{t('create.d1h')}</option>
                  <option value={86400}>{t('create.d1d')}</option>
                  <option value={86400 * 7}>{t('create.d7d')}</option>
                  <option value={86400 * 30}>{t('create.d30d')}</option>
                </select>
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={DUR_STEPS.length - 1}
                  step={1}
                  value={durSliderIdx}
                  style={{ ['--p' as string]: `${(durSliderIdx / (DUR_STEPS.length - 1)) * 100}%` }}
                  onChange={(e) => setDuration(DUR_STEPS[Number(e.target.value)])}
                  disabled={busy}
                  aria-label={t('create.fDuration')}
                />
                <span className="hint">{t('create.endsAt', { date: fmtDate(nowSec() + duration, lang) })}</span>
              </div>
            </div>

            <div className="field">
              <label className="label">{t('create.fCategory')}</label>
              <div className="chips">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`chip ${category === c.id ? 'chip--active' : ''}`}
                      onClick={() => setCategory(c.id)}
                      disabled={busy}
                    >
                      <Icon size={15} />
                      {t(`cat.${c.id}` as TKey)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="field">
              <label className="label">{t('create.fCover')}</label>
              <div className="covers">
                {CATEGORIES.map((c) => {
                  const selected = !img.trim() && category === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`cover-opt ${selected ? 'selected' : ''}`}
                      onClick={() => {
                        setCategory(c.id)
                        setImg('')
                      }}
                      disabled={busy}
                    >
                      <img src={c.cover} alt={t(`cat.${c.id}` as TKey)} />
                      {selected && (
                        <span className="cover-opt__check">
                          <Check size={12} />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="field">
              <label className="label">
                <span>{t('create.fCoverCustom')}</span>
                <span className={`counter ${imgLen > LIMITS.imageUrl ? 'over' : ''}`}>
                  {imgLen}/{LIMITS.imageUrl}
                </span>
              </label>
              <input
                type="text"
                className="input"
                value={img}
                onChange={(e) => setImg(e.target.value)}
                placeholder="https://..."
                disabled={busy}
              />
            </div>

            {error && <div className="error-text">{error}</div>}

            <div>
              {!publicKey ? (
                <WalletMultiButton style={{ width: '100%', justifyContent: 'center' }} />
              ) : (
                <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
                  <Sparkles size={18} />
                  {t('create.submit')}
                </button>
              )}
              <p className="hint" style={{ textAlign: 'center', marginTop: 14 }}>
                {t('create.rules')}
              </p>
            </div>
          </form>

          {/* Right Sticky Column: Live Mathematical Anti-Scam Analyzer */}
          <aside className="preview-sticky">
            <div className="preview-label">
              <Calculator size={14} />
              {t('analyzer.title')}
            </div>

            <div className="card card--pad analyzer">
              <p className="muted" style={{ fontSize: 13 }}>
                {t('analyzer.subtitle')}
              </p>

              <div className="analyzer__head">
                <div>
                  <div className="dim" style={{ fontSize: 12 }}>
                    {t('analyzer.trust')}
                  </div>
                  <div className="analyzer__score gradient-text">
                    {plan.trustScore}
                    <small>/ 100</small>
                  </div>
                </div>
                <span className={`badge ${riskBadgeClass}`}>
                  <ShieldCheck size={13} />
                  {t(`analyzer.risk.${plan.riskLevel}` as TKey)}
                </span>
              </div>

              <div>
                <div className="tranche-bar">
                  <div className="tranche-bar__seg--0" style={{ width: `${plan.tranche1Pct}%` }} />
                  <div className="tranche-bar__seg--1" style={{ width: `${plan.tranche2Pct}%` }} />
                  <div className="tranche-bar__seg--2" style={{ width: `${plan.tranche3Pct}%` }} />
                </div>
                <div className="hint" style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    {t('analyzer.escrowLocked')}: <b>{plan.escrowProtectedPct}%</b>
                  </span>
                  <span>
                    {t('analyzer.reviewWindow')}: <b>{fmtDuration(plan.reviewWindowSec, t)}</b>
                  </span>
                </div>
              </div>

              <div className="tranche-list">
                <div className="tranche-row">
                  <div className="tranche-row__left">
                    <span className="tranche-row__dot" style={{ background: '#a66bff' }} />
                    <span>{t('ms.stage0')}</span>
                  </div>
                  <div className="tranche-row__right">
                    <b>{plan.tranche1Pct}%</b> · {fmtSol(plan.startLamports)} SOL
                  </div>
                </div>
                <div className="tranche-row">
                  <div className="tranche-row__left">
                    <span className="tranche-row__dot" style={{ background: '#3ee0ff' }} />
                    <span>{t('ms.stage1')}</span>
                  </div>
                  <div className="tranche-row__right">
                    <b>{plan.tranche2Pct}%</b> · {fmtSol(plan.mvpLamports)} SOL
                  </div>
                </div>
                <div className="tranche-row">
                  <div className="tranche-row__left">
                    <span className="tranche-row__dot" style={{ background: '#19f0a8' }} />
                    <span>{t('ms.stage2')}</span>
                  </div>
                  <div className="tranche-row__right">
                    <b>{plan.tranche3Pct}%</b> · {fmtSol(plan.finalLamports)} SOL
                  </div>
                </div>
              </div>

              <div className="analyzer__factors">
                <div className="analyzer__factor">
                  <span>{t('analyzer.factorCat')}</span>
                  <b>{plan.factors.categoryBasePct}%</b>
                </div>
                <div className="analyzer__factor">
                  <span>{t('analyzer.factorGoal')}</span>
                  <b>
                    {plan.factors.goalAdjPct > 0 ? `+${plan.factors.goalAdjPct}%` : `${plan.factors.goalAdjPct}%`}
                  </b>
                </div>
                <div className="analyzer__factor">
                  <span>{t('analyzer.factorDur')}</span>
                  <b>
                    {plan.factors.durationAdjPct > 0 ? `+${plan.factors.durationAdjPct}%` : `${plan.factors.durationAdjPct}%`}
                  </b>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
