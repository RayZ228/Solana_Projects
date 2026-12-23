import type { MouseEvent } from 'react'

/**
 * Zero-rerender 3D tilt + spotlight pointer handlers for glass cards.
 * Mutates CSS custom properties (`--mx`, `--my`, `--rx`, `--ry`) directly on the element.
 */
export function onSpotlightMove(e: MouseEvent<HTMLElement>, maxDeg = 4) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  const x = (e.clientX - rect.left) / rect.width
  const y = (e.clientY - rect.top) / rect.height
  el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`)
  el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
  el.style.setProperty('--rx', `${((0.5 - y) * maxDeg * 2).toFixed(2)}deg`)
  el.style.setProperty('--ry', `${((x - 0.5) * maxDeg * 2).toFixed(2)}deg`)
}

export function onSpotlightLeave(e: MouseEvent<HTMLElement>) {
  const el = e.currentTarget
  el.style.setProperty('--rx', '0deg')
  el.style.setProperty('--ry', '0deg')
}
