import { type RefObject, useLayoutEffect } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED).matches
}

/**
 * Os efeitos de página da apresentação: cada bloco `.rv` entra uma vez, quando chega à tela
 * (`data-rvd`), e quem abre um endereço com âncora cai na seção.
 *
 * Tudo é marcado por atributo, nunca por classe: o React não mexe em atributo que ele não declarou.
 * Com "reduzir movimento" ligado nada fica escondido à espera de animação.
 */
export function usePageEffects(rootRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return

    let reveal: IntersectionObserver | undefined
    if (typeof IntersectionObserver !== 'undefined' && !reducedMotion()) {
      root.setAttribute('data-rv', '')
      reveal = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue
            entry.target.setAttribute('data-rvd', '')
            reveal?.unobserve(entry.target)
          }
        },
        { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
      )
      for (const block of root.querySelectorAll<HTMLElement>('.rv')) reveal.observe(block)
    }

    // Quem chega com âncora na URL (/#duvidas) cai na seção: a página só existe depois do React.
    const anchor = window.location.hash.slice(1)
    if (anchor) document.getElementById(decodeURIComponent(anchor))?.scrollIntoView?.()

    return () => {
      reveal?.disconnect()
      root.removeAttribute('data-rv')
    }
  }, [rootRef])
}
