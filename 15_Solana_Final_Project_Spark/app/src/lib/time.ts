import { useEffect, useState } from 'react'
import type { TKey } from './i18n'

type T = (key: TKey, vars?: Record<string, string | number>) => string

/** Re-renders the caller every `ms` and returns the current unix time in seconds. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

export function splitDuration(totalSec: number) {
  const s = Math.max(0, Math.floor(totalSec))
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
}

/** Compact "2d 4h" / "12m 05s" style label. */
export function fmtDuration(totalSec: number, t: T) {
  const { d, h, m, s } = splitDuration(totalSec)
  if (d > 0) return `${d}${t('time.d')} ${h}${t('time.h')}`
  if (h > 0) return `${h}${t('time.h')} ${m}${t('time.m')}`
  if (m > 0) return `${m}${t('time.m')} ${String(s).padStart(2, '0')}${t('time.s')}`
  return `${s}${t('time.s')}`
}

export function timeAgo(ts: number, t: T) {
  const diff = Math.floor(Date.now() / 1000) - ts
  if (diff < 15) return t('time.justNow')
  return t('time.ago', { t: fmtDuration(diff, t) })
}

export function fmtDate(ts: number, lang: string) {
  return new Date(ts * 1000).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
