import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cx } from '../../ui'

export interface DeckPane {
  id: string
  tab: string
  /** Um número ou nome curto ao lado da aba. */
  meta?: string
  content: ReactNode
}

export interface DeckProps {
  label: string
  panes: readonly DeckPane[]
  /** Abas em coluna a partir de 1000 px. */
  rail?: boolean
}

/** Uma tela por vez, em abas, com o indicador deslizando até a escolhida. As setas trocam de aba. */
export function Deck({ label, panes, rail }: DeckProps) {
  const [current, setCurrent] = useState(
    () => panes.find((pane) => `#${pane.id}` === window.location.hash)?.id ?? panes[0]?.id,
  )
  const list = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<CSSProperties>({})

  const measure = useCallback(() => {
    const tab = list.current?.querySelector<HTMLElement>(`[data-tab="${current}"]`)
    if (!tab) return
    setBox({
      width: tab.offsetWidth,
      height: tab.offsetHeight,
      transform: `translate(${tab.offsetLeft}px,${tab.offsetTop}px)`,
    })
  }, [current])

  useLayoutEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  // um link para `#aba` (o rodapé) abre a aba dele
  useEffect(() => {
    const onHash = () => {
      const id = panes.find((pane) => `#${pane.id}` === window.location.hash)?.id
      if (id === undefined) return
      setCurrent(id)
      list.current?.scrollIntoView?.()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [panes])

  const move = (step: number) => {
    const index = panes.findIndex((pane) => pane.id === current)
    const next = panes[(index + step + panes.length) % panes.length]
    if (!next) return
    setCurrent(next.id)
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus()
  }

  return (
    <div className={cx('deck', rail && 'rail')}>
      <div
        className="tabset"
        role="tablist"
        aria-label={label}
        ref={list}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') move(1)
          else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') move(-1)
          else return
          event.preventDefault()
        }}
      >
        <i className="ind" style={box} aria-hidden="true" />
        {panes.map((pane) => (
          <button
            key={pane.id}
            type="button"
            role="tab"
            data-tab={pane.id}
            aria-selected={pane.id === current}
            aria-controls={pane.id}
            tabIndex={pane.id === current ? 0 : -1}
            onClick={() => setCurrent(pane.id)}
          >
            {pane.tab}
            {pane.meta !== undefined ? <small>{pane.meta}</small> : null}
          </button>
        ))}
      </div>
      <div className="panes">
        {panes.map((pane) => (
          <div
            key={pane.id}
            className="pane"
            id={pane.id}
            role="tabpanel"
            aria-label={pane.tab}
            hidden={pane.id !== current}
          >
            {pane.content}
          </div>
        ))}
      </div>
    </div>
  )
}
