import { useLayoutEffect, type RefObject } from 'react'
import { animate } from 'motion/mini'

const preference = '(prefers-reduced-motion: reduce)'
const transition = { duration: 0.16, ease: [0.2, 0.75, 0.25, 1] as const }
const entrance = {
  page: { opacity: [0.78, 1], transform: ['translateY(4px)', 'none'] },
  search: { opacity: [0.85, 1], transform: ['translateY(-4px)', 'none'] },
  clip: { opacity: [0.65, 1] },
}

export function useEntrance<T extends HTMLElement>(ref: RefObject<T | null>, surface: keyof typeof entrance, identity?: string) {
  useLayoutEffect(() => {
    const media = window.matchMedia(preference)
    if (!ref.current || media.matches) return
    const animation = animate(ref.current, entrance[surface], transition)
    const finish = () => animation.complete()
    media.addEventListener('change', finish)
    return () => {
      media.removeEventListener('change', finish)
      animation.cancel()
    }
  }, [ref, surface, identity])
}
