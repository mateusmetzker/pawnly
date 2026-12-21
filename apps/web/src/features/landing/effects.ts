import { type RefObject, useLayoutEffect } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED).matches
}

/**
 * Os efeitos de página da apresentação, os mesmos do protótipo:
 *
 * - a barra Volt do topo acompanha a rolagem;
 * - cada bloco `.rv` entra uma vez, em cascata, quando chega à tela (`data-rvd`);
 * - as animações em laço de `[data-live]` só rodam com o bloco na tela (`data-on`);
 * - o halo dos cartões noturnos segue o ponteiro.
 *
 * Tudo é marcado por atributo, nunca por classe: o React não mexe em atributo que ele não declarou.
 * Com "reduzir movimento" ligado nada fica escondido à espera de animação, e o CSS já não anima.
 */
export function usePageEffects(rootRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return

    const bar = root.querySelector<HTMLElement>('.sprog i')
    let frame = 0
    const paint = () => {
      frame = 0
      const max = document.documentElement.scrollHeight - window.innerHeight
      if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`
    }
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(paint)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    paint()

    const onPointer = (event: PointerEvent) => {
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>('.bx') : null
      if (!card) return
      const box = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${event.clientX - box.left}px`)
      card.style.setProperty('--my', `${event.clientY - box.top}px`)
    }
    root.addEventListener('pointermove', onPointer)

    const live = [...root.querySelectorAll<HTMLElement>('[data-live]')]
    const observers: IntersectionObserver[] = []
    if (typeof IntersectionObserver === 'undefined') {
      for (const block of live) block.setAttribute('data-on', '')
    } else {
      const onScreen = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            entry.target.toggleAttribute('data-on', entry.isIntersecting)
            if (entry.isIntersecting) entry.target.setAttribute('data-seen', '')
          }
        },
        { rootMargin: '80px 0px' },
      )
      for (const block of live) onScreen.observe(block)
      observers.push(onScreen)

      if (!reducedMotion()) {
        root.setAttribute('data-rv', '')
        const reveal = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue
              entry.target.setAttribute('data-rvd', '')
              reveal.unobserve(entry.target)
            }
          },
          { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
        )
        for (const block of root.querySelectorAll<HTMLElement>('.rv')) {
          let before = 0
          for (let sibling = block.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
            if (sibling.classList.contains('rv')) before++
          }
          block.style.setProperty('--rd', `${Math.min(before, 5) * 0.07}s`)
          reveal.observe(block)
        }
        observers.push(reveal)
      }
    }

    // Quem chega com âncora na URL (/#duvidas) cai na seção: a página só existe depois do React.
    const anchor = window.location.hash.slice(1)
    if (anchor) document.getElementById(decodeURIComponent(anchor))?.scrollIntoView?.()

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      root.removeEventListener('pointermove', onPointer)
      for (const observer of observers) observer.disconnect()
      if (frame !== 0) cancelAnimationFrame(frame)
      root.removeAttribute('data-rv')
    }
  }, [rootRef])
}
