import { useEffect } from 'react'

/**
 * Observes elements with `.reveal` and triggers the deck-style blur-to-sharp
 * staggered entrance animation once they enter the viewport.
 */
export function useScrollReveal(depKey?: string | number) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal'))
    if (els.length === 0) return

    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.forEach((el) => el.classList.add('is-visible'))
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
            io.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
    )

    els.forEach((el) => {
      if (!el.classList.contains('is-visible')) io.observe(el)
    })

    return () => io.disconnect()
  }, [depKey])
}
