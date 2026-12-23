import { useEffect, useRef, useState } from 'react'

type Props = {
  value: number
  duration?: number
  format?: (n: number) => string
}

/**
 * Smooth requestAnimationFrame ease-out counter for live Solana stats & Treasury KPIs.
 */
export function CountUp({ value, duration = 780, format }: Props) {
  const [display, setDisplay] = useState(value)
  const fromRef = useRef(value)

  useEffect(() => {
    const startVal = fromRef.current
    if (startVal === value) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fromRef.current = value
      const id = requestAnimationFrame(() => setDisplay(value))
      return () => cancelAnimationFrame(id)
    }
    const start = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = startVal + (value - startVal) * eased
      fromRef.current = next
      setDisplay(t >= 1 ? value : next)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  if (format) return <>{format(display)}</>
  return <>{Math.round(display).toLocaleString('en-US')}</>
}
