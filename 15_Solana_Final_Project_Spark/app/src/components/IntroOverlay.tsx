import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { SparkLogo } from './SparkLogo'

export function IntroOverlay({ ready, onEnter }: { ready: boolean; onEnter: () => void }) {
  const { lang, setLang } = useI18n()
  const [exiting, setExiting] = useState(false)

  const leave = () => {
    if (exiting) return
    setExiting(true)
    setTimeout(onEnter, 420)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape' || e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        leave()
      }
    }
    let wheelSum = 0
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0) {
        wheelSum += e.deltaY
        if (wheelSum > 60) leave()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onWheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exiting])

  return (
    <div
      className={`cine-overlay cine-overlay--intro ${ready ? 'is-ready' : ''} ${exiting ? 'is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Spark Intro"
    >
      <div className="cine-header">
        <div className="brand">
          <SparkLogo size={32} className="brand__logo" />
          <span>Spark</span>
        </div>
        <div className="cine-header__tools">
          <div className="lang-toggle">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
              EN
            </button>
            <button type="button" className={lang === 'ru' ? 'active' : ''} onClick={() => setLang('ru')}>
              RU
            </button>
          </div>
          <button type="button" className="cine-skip" onClick={leave}>
            {lang === 'ru' ? 'Пропустить' : 'Skip'}
          </button>
        </div>
      </div>

      <div className="cine-intro__block">
        <h1>
          {lang === 'ru' ? (
            <>Краудфандинг, где деньги выдают за&nbsp;результат</>
          ) : (
            <>Crowdfunding where funds unlock for&nbsp;results</>
          )}
        </h1>
        <p>
          {lang === 'ru'
            ? 'Spark держит сборы в контракте Solana и открывает фаундеру следующий транш, когда бэкеры приняли его работу.'
            : 'Spark locks SOL in a Solana PDA escrow and unlocks each founder tranche only after verified Proof of Work.'}
        </p>
        <div className="cine-intro__row">
          <button type="button" className="btn btn--primary btn--lg" onClick={leave}>
            {lang === 'ru' ? 'Войти в Spark' : 'Enter Spark'}
            <ArrowRight size={17} />
          </button>
          <span className="cine-hint">
            {lang === 'ru' ? 'или нажмите Enter / прокрутите вниз' : 'or press Enter / scroll down'}
          </span>
        </div>
      </div>
    </div>
  )
}
