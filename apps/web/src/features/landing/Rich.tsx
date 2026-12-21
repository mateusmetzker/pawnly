import { Fragment } from 'react'

export interface RichProps {
  /** Texto do arquivo de tradução; o trecho entre `**` ganha destaque. */
  text: string
  /** A marca do destaque: `b` (padrão) ou `em`, o marca-texto dos títulos. */
  as?: 'b' | 'em'
}

/** Texto com destaque: `Open source sob licença **MIT**.` vira texto com um `<b>` no meio. */
export function Rich({ text, as: Mark = 'b' }: RichProps) {
  const parts = text.split('**')
  return (
    <>
      {parts.map((part, index) =>
        // biome-ignore lint/suspicious/noArrayIndexKey: UI-03 - pedaços de um texto fixo, sempre na mesma ordem
        index % 2 === 1 ? <Mark key={index}>{part}</Mark> : <Fragment key={index}>{part}</Fragment>,
      )}
    </>
  )
}
