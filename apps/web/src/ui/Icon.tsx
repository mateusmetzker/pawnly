import type { ReactNode } from 'react'
import { cx } from './cx'

/**
 * Ícones de traço do protótipo (24x24, traço 2, pontas arredondadas): desenho próprio, MIT.
 * O desenho entra direto no SVG de cada ícone, sem sprite na página e sem pedido de rede.
 */
const ICONS = {
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  play: <path d="M8 5.5v13l11-6.5z" />,
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  trail: (
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="18" cy="19" r="2" />
      <path d="M6 7v2a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4" />
    </>
  ),
  puzzle: (
    <path d="M9 5V4a2 2 0 1 1 4 0v1h4a1 1 0 0 1 1 1v4h1a2 2 0 1 1 0 4h-1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H5a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H4V6a1 1 0 0 1 1-1z" />
  ),
  book: (
    <path d="M12 6.5C10.4 5.2 8.2 4.5 5 4.5a1 1 0 0 0-1 1V17a1 1 0 0 0 1 1c3.2 0 5.4.7 7 2 1.6-1.3 3.8-2 7-2a1 1 0 0 0 1-1V5.5a1 1 0 0 0-1-1c-3.2 0-5.4.7-7 2zM12 6.5V20" />
  ),
  chart: <path d="M5 20v-8M12 20V5M19 20v-5M3 20h18" />,
  level: <path d="M5 20v-3M10 20v-7M15 20V9M20 20V4" />,
  bulb: (
    <path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.4-1.5 1.1-2A6 6 0 0 0 12 3z" />
  ),
  undo: <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  flag: <path d="M5 21V4M5 4.5h12l-2.5 4 2.5 4H5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />,
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  wifi: <path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0M12 19.5h.01" />,
  wifioff: (
    <path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0M12 19.5h.01M3.5 3.5l17 17" />
  ),
  lock: (
    <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z" />
  ),
  code: <path d="M8 8l-5 4 5 4M16 8l5 4-5 4M13.5 5l-3 14" />,
  flame: <path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 .8-3.4 2-4.5.2 1.6.9 2.5 2 3 0-3.2-.7-6 1-9z" />,
  shuffle: <path d="M16 4h4v4M4 20L20 4M20 16v4h-4M14.5 14.5L20 20M4 4l5 5" />,
  crown: <path d="M4 8l4 4 4-7 4 7 4-4-1.6 10H5.6z" />,
  pawn: (
    <>
      <circle cx="12" cy="6.5" r="3" />
      <path d="M9 11h6M10.3 11c0 3-1.2 5.2-3.3 7h10c-2.1-1.8-3.3-4-3.3-7M6 21h12" />
    </>
  ),
  knight: (
    <path d="M7 21h11M8.5 21c.2-4 3.5-5.6 3.5-9l-3 1.5-2.5-.5-.5-1.7 4-4.3.5-3 2 2c3.5.5 6 3.5 6 8 0 2.5-.4 4.8-1 7M11.5 8.5h.01" />
  ),
  king: (
    <path d="M12 2.5v4M10 4.5h4M12 6.5c-2.2 0-5 1.3-5 4 0 2.2 1.2 4 2.5 6h5c1.3-2 2.5-3.8 2.5-6 0-2.7-2.8-4-5-4zM7 20.5h10" />
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  trophy: (
    <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.5a2.5 2.5 0 0 0 2.7 3.5M16 6h2.5a2.5 2.5 0 0 1-2.7 3.5M12 13v4.5M8.5 20.5h7M9.5 17.5h5" />
  ),
  sync: <path d="M20 11a8 8 0 0 0-14.3-3.9L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 3.9L20 15M20 20v-5h-5" />,
  keyboard: (
    <path d="M4 7h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM7 10.5h.01M11 10.5h.01M15 10.5h.01M8 14h8" />
  ),
  tap: (
    <path d="M9 11.5V5.5a1.5 1.5 0 0 1 3 0V10l4.7 1c.9.2 1.5 1 1.4 2l-.6 4.6a3 3 0 0 1-3 2.6h-3.2a3 3 0 0 1-2.5-1.3l-2.3-3.4a1.4 1.4 0 0 1 2.2-1.7z" />
  ),
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0" />,
  mail: <path d="M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3.5 7.5l8.5 6 8.5-6" />,
  shield: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2.2 2.2L15 10.5" />,
  phone: (
    <path d="M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2" />
  ),
  monitor: <path d="M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 20h6M12 16v4" />,
  board: <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM12 4v16M4 12h16" />,
  cpu: (
    <path d="M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM10 10h4v4h-4zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
  ),
  a11y: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5h.01M8 10.5l4 1 4-1M12 11.5V14M12 14l-2.5 3.5M12 14l2.5 3.5" />
    </>
  ),
  calendar: <path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4" />,
  bolt: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  spark: <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" />,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  smile: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
    </>
  ),
  zzz: <path d="M5 6h5l-5 6h5M13 12h6l-6 7h6" />,
  cap: <path d="M2.5 9L12 5l9.5 4-9.5 4zM6.5 11v4.5c1.5 1.4 3.3 2 5.5 2s4-.6 5.5-2V11M21.5 9v5" />,
  scale: <path d="M12 4v16M7 20h10M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z" />,
  chat: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  exit: <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h10" />,
  git: (
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="8" r="2" />
      <path d="M6 7v10M18 10c0 3.5-4 4.5-12 5" />
    </>
  ),
} as const satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

/** Todos os nomes de ícone do kit. */
export const ICON_NAMES = Object.keys(ICONS) as IconName[]

/** Diz se o texto (por exemplo o `icon` de uma lição) é um ícone do kit. */
export function isIconName(name: string): name is IconName {
  return Object.hasOwn(ICONS, name)
}

export interface IconProps {
  name: IconName
  className?: string
}

/** Ícone de traço, sempre decorativo: o nome acessível fica no controle que o contém. */
export function Icon({ name, className }: IconProps) {
  return (
    <svg className={cx('i', className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  )
}
