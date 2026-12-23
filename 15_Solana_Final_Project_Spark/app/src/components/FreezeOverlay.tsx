import { useEffect, useState } from 'react'
import { ArrowRight, ShieldAlert, Snowflake } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import type { FreezeSplashInfo } from './SparkWorld'

export function FreezeOverlay({ info, onContinue }: { info: FreezeSplashInfo; onContinue: () => void }) {
  const { lang } = useI18n()
  const [exiting, setExiting] = useState(false)

  const leave = () => {
    if (exiting) return
    setExiting(true)
    setTimeout(onContinue, 420)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        leave()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exiting])

  const title =
    lang === 'ru'
      ? info.reason === 'veto'
        ? 'Больше 50% вето — эскроу замерзает'
        : info.reason === 'ghost'
          ? 'Дедлайн отчёта просрочен — эскроу замерзает'
          : 'Эскроу заморожен антискам-защитой'
      : info.reason === 'veto'
        ? 'Over 50% veto — escrow freezes'
        : info.reason === 'ghost'
          ? 'Proof deadline missed — escrow freezes'
          : 'Escrow frozen by anti-scam protection'

  return (
    <div
      className={`cine-overlay cine-overlay--freeze is-ready ${exiting ? 'is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Frozen"
    >
      <div className="cine-freeze__block">
        <div className="cine-freeze__badge">
          <Snowflake size={14} />
          <span>ANTI-SCAM · FROZEN = TRUE</span>
        </div>

        <h2>{title}</h2>

        <p>
          {lang === 'ru' ? (
            <>
              Контракт перевёл кампанию <b>«{info.campaignTitle}»</b> в статус <code>frozen = true</code>. Фаундер
              больше не выведет ни лампорта — остаток <b>{info.protectedSol} SOL</b> ({info.protectedPct}%) защищён в
              эскроу и ждёт бэкеров.
            </>
          ) : (
            <>
              The smart contract locked <b>“{info.campaignTitle}”</b> with <code>frozen = true</code>. The founder can
              no longer withdraw a single lamport — <b>{info.protectedSol} SOL</b> ({info.protectedPct}%) stays
              protected in escrow for backers.
            </>
          )}
        </p>

        <p className="cine-freeze__sub">
          {lang === 'ru'
            ? 'Возврат пропорциональной доли открыт немедленно. Комиссия протокола Spark на возвраты — 0%.'
            : 'Proportional refunds are open immediately. Spark charges 0% protocol fee on refunds.'}
        </p>

        <div className="cine-freeze__row">
          <button type="button" className="cine-freeze__cta" onClick={leave}>
            <ShieldAlert size={17} />
            {lang === 'ru' ? 'Перейти к возврату SOL' : 'Continue to Refund'}
            <ArrowRight size={16} />
          </button>
          <span className="cine-freeze__hint">{lang === 'ru' ? 'Esc или Enter' : 'Esc or Enter'}</span>
        </div>
      </div>
    </div>
  )
}
