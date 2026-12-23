import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Crosshair, ExternalLink, Shield, ShieldCheck, Zap } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { PROGRAM_ID, explorerUrl, shortAddr } from '../lib/spark'
import { useWorld } from '../components/SparkWorld'

type AttackDef = {
  id: number
  titleRu: string
  titleEn: string
  vectorRu: string
  vectorEn: string
  guardRu: string
  guardEn: string
  code: string
  errCode: string
}

const ATTACKS: AttackDef[] = [
  {
    id: 0,
    titleRu: 'Вывод чужих денег',
    titleEn: 'Unauthorized Withdrawal',
    vectorRu: 'Чужой кошелёк вызывает withdraw, cancel или withdraw_fees на чужом PDA',
    vectorEn: 'Attacker invokes withdraw, cancel, or withdraw_fees on another owner’s PDA',
    guardRu: 'Каждая привилегированная инструкция требует криптографическую подпись владельца',
    guardEn: 'Every privileged instruction enforces signer + owner verification',
    code: "Signer<'info> + has_one = creator/admin",
    errCode: 'SparkError::Unauthorized',
  },
  {
    id: 1,
    titleRu: 'Подмена аккаунта (PDA Spoofing)',
    titleEn: 'Account Substitution (PDA Spoofing)',
    vectorRu: 'Злоумышленник подсовывает фальшивый аккаунт вместо канонического эскроу или Казны',
    vectorEn: 'Attacker passes a spoofed account instead of the canonical Campaign or Treasury PDA',
    guardRu: 'Канонические seeds и bump сверяются Anchor-констрейнтами в каждой инструкции',
    guardEn: 'Canonical seeds and saved bump are verified on every single instruction',
    code: 'seeds = [b"campaign", creator, &id], bump = campaign.bump',
    errCode: 'ConstraintSeeds',
  },
  {
    id: 2,
    titleRu: 'Переполнение чисел',
    titleEn: 'Integer Overflow / Precision Loss',
    vectorRu: 'Попытка переполнить u64 при умножении больших сумм на базисные пункты',
    vectorEn: 'Overflowing u64 sums or losing lamports during basis-point fee/tranche division',
    guardRu: 'Все операции через checked_add/sub/mul, проценты считаются в u128',
    guardEn: 'All arithmetic uses checked_* ops with u128 intermediates before / 10_000',
    code: '(gross as u128).checked_mul(fee_bps as u128) / 10_000',
    errCode: 'SparkError::Overflow',
  },
  {
    id: 3,
    titleRu: 'Двойной голос и Sybil-дробление',
    titleEn: 'Double Voting & Sybil Split',
    vectorRu: 'Бэкер голосует повторно или дробит вклад на 100 кошельков ради перевеса',
    vectorEn: 'Backer votes twice on one milestone or splits SOL across 100 wallets',
    guardRu: 'Вес голоса = реальные SOL вкладов, повторный голос на этапе заблокирован',
    guardEn: 'Stake-weighted strictly by SOL; last_voted_milestone blocks repeat voting',
    code: 'contribution.last_voted_milestone < campaign.current_milestone',
    errCode: 'SparkError::AlreadyVoted',
  },
  {
    id: 4,
    titleRu: 'Жадный админ (>10% комиссия)',
    titleEn: 'Admin Fee Rug-Pull (>10%)',
    vectorRu: 'Скомпрометированный админ задирает комиссию до 99% или лезет в эскроу кампании',
    vectorEn: 'Compromised admin raises fee to 99% or tries to drain campaign escrows',
    guardRu: 'Жёсткий потолок 10% зашит в байткод; у админа вообще нет доступа к Campaign PDA',
    guardEn: 'Hard 10% cap enforced in bytecode; admin has zero access to campaign PDAs',
    code: 'require!(fee_bps <= MAX_FEE_BPS /* 1000 */, FeeTooHigh)',
    errCode: 'SparkError::FeeTooHigh',
  },
  {
    id: 5,
    titleRu: 'Слив ренты и пыль округления',
    titleEn: 'Rent Drain & Dust Lock',
    vectorRu: 'Вывод ниже rent-exemption или остаток 1 лампорта, блокирующий закрытие PDA',
    vectorEn: 'Withdrawing below rent-exemption or leaving 1-lamport dust blocking close',
    guardRu: 'move_lamports хранит минимум rent; закрытие проверяет счётчик рефандов',
    guardEn: 'move_lamports guards Rent::minimum_balance; close tracks refunded_donors',
    code: 'require!(new_from >= Rent::get()?.minimum_balance(len))',
    errCode: 'SparkError::InsufficientVaultFunds',
  },
  {
    id: 6,
    titleRu: 'Пропавший фаундер (Ghosting)',
    titleEn: 'Founder Abandonment (Ghosting)',
    vectorRu: 'Фаундер забирает Транш 1 и исчезает, никогда не отправляя отчёт по MVP',
    vectorEn: 'Founder withdraws Tranche 1 and disappears without submitting Proof of Work',
    guardRu: 'Таймер milestone_deadline ставится сам; по просрочке любой бэкер замораживает эскроу',
    guardEn: 'milestone_deadline arms automatically; any backer can call freeze_campaign()',
    code: 'milestone_state == MS_IDLE && now >= milestone_deadline',
    errCode: 'CampaignFrozen → Refund 0%',
  },
]

export default function Security() {
  const { lang } = useI18n()
  const { setScene, fireAttack, onAttack } = useWorld()
  const [activeIdx, setActiveIdx] = useState<number>(0)
  const [deflected, setDeflected] = useState<number>(7)
  const [barrageBusy, setBarrageBusy] = useState(false)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    setScene('security', 0.06)
    onAttack((idx) => {
      setActiveIdx(idx)
      setDeflected((n) => n + 1)
    })
    return () => {
      onAttack(null)
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [setScene, onAttack])

  const triggerSingle = (idx: number) => {
    setActiveIdx(idx)
    fireAttack(idx)
  }

  const triggerBarrage = () => {
    if (barrageBusy) return
    setBarrageBusy(true)
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
    ATTACKS.forEach((_, i) => {
      const id = window.setTimeout(() => {
        fireAttack(i)
        if (i === ATTACKS.length - 1) setBarrageBusy(false)
      }, i * 520)
      timersRef.current.push(id)
    })
  }

  const active = ATTACKS[activeIdx] ?? ATTACKS[0]

  return (
    <div className="page" style={{ paddingTop: 22 }}>
      <div className="container">
        <div className="sec-grid">
          <div className="sec-left">
            <div className="kicker">SECURITY AUDIT · РО4 · LIB.RS</div>
            <h1 className="sec-title">
              {lang === 'ru' ? (
                <>Семь атак, которые контракт отбивает</>
              ) : (
                <>Seven attacks the contract deflects</>
              )}
            </h1>
            <p className="muted" style={{ marginTop: 14, maxWidth: 560, fontSize: 15.5 }}>
              {lang === 'ru'
                ? 'Нажмите на любую атаку — красный луч ударит в 3D-щит смарт-контракта справа и покажет точную проверку в Rust-коде.'
                : 'Click any attack vector to fire a bolt at the 3D smart-contract shield and inspect the exact Rust guard in lib.rs.'}
            </p>

            <div className="sec-actions">
              <button type="button" className="btn btn--danger" onClick={triggerBarrage} disabled={barrageBusy}>
                <Zap size={16} />
                {barrageBusy
                  ? lang === 'ru'
                    ? 'Идёт шквал атак…'
                    : 'Firing barrage…'
                  : lang === 'ru'
                    ? 'Шквал из 7 атак'
                    : 'Fire all 7 attacks'}
              </button>
              <a
                href={explorerUrl('address', PROGRAM_ID.toBase58())}
                target="_blank"
                rel="noreferrer"
                className="btn btn--ghost"
              >
                <span className="mono">{shortAddr(PROGRAM_ID, 4)}</span>
                <ExternalLink size={14} />
              </a>
            </div>

            <div className="sec-telemetry">
              <span className="sec-pill sec-pill--red">
                <Shield size={13} />
                {lang === 'ru' ? 'Отбито ударов:' : 'Deflected:'} <b className="mono">{deflected}</b>
              </span>
              <span className="sec-pill sec-pill--mint">
                <CheckCircle2 size={13} />
                Rust Unit: <b>5/5</b>
              </span>
              <span className="sec-pill sec-pill--mint">
                <ShieldCheck size={13} />
                Devnet E2E: <b>PASS</b>
              </span>
            </div>

            <ul className="sec-list">
              {ATTACKS.map((a) => {
                const hit = a.id === activeIdx
                return (
                  <li key={a.id} className={hit ? 'hit' : ''}>
                    <button type="button" onClick={() => triggerSingle(a.id)}>
                      <div className="sec-list__head">
                        <span className="sec-list__num mono">0{a.id + 1}</span>
                        <b>{lang === 'ru' ? a.titleRu : a.titleEn}</b>
                        <Crosshair size={14} className="sec-list__icon" />
                      </div>
                      <span className="sec-list__desc">{lang === 'ru' ? a.guardRu : a.guardEn}</span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="card card--pad sec-inspector">
              <div className="sec-inspector__top">
                <span className="badge badge--frozen">
                  0{active.id + 1} · {lang === 'ru' ? active.titleRu : active.titleEn}
                </span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--mint)' }}>
                  {active.errCode}
                </span>
              </div>
              <p className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>
                <b style={{ color: 'var(--ink)' }}>{lang === 'ru' ? 'Вектор: ' : 'Vector: '}</b>
                {lang === 'ru' ? active.vectorRu : active.vectorEn}
              </p>
              <code className="sec-code">{active.code}</code>
            </div>
          </div>

          {/* Right side stays completely open so the spinning 3D Hexagonal Shield + attack bolts shine */}
          <div className="sec-stage-caption">
            <span className="dot" style={{ color: 'var(--red)' }} />
            <span>
              <b>0{active.id + 1}</b> · {lang === 'ru' ? active.titleRu : active.titleEn} → <b style={{ color: 'var(--mint)' }}>BLOCKED</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
