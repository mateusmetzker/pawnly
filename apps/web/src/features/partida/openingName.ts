import type { Opening } from '@pawnly/core'
import {
  type Color,
  indiceDeAberturas,
  type Move,
  type NomeDaAbertura,
  nomeNaPartida,
  startPosition,
  tryUci,
} from '@pawnly/core'
import { useEffect, useMemo, useState } from 'react'
import { callApi, ROUTES } from '../../lib/api'
import { CONTENT_KEYS, contentCache } from '../../lib/content'
import { useOpenings } from '../../lib/store'

/** Todas as aberturas do app, para reconhecer a partida. `null` enquanto falta alguma: meio índice daria nome errado. */
function useAllOpenings(): Opening[] | null {
  const list = useOpenings().data
  const [all, setAll] = useState<Opening[] | null>(null)
  useEffect(() => {
    if (!list) return
    let current = true
    const ids = list.openings.map((opening) => opening.id)
    void Promise.all(
      ids.map((id) =>
        contentCache.load(CONTENT_KEYS.opening(id), () => callApi(ROUTES.contentOpening, { params: { id } })),
      ),
    ).then(() => {
      const loaded = ids.map((id) => contentCache.peek<Opening>(CONTENT_KEYS.opening(id)))
      if (current && loaded.every((opening) => opening !== undefined)) setAll(loaded as Opening[])
    })
    return () => {
      current = false
    }
  }, [list])
  return all
}

/** O nome da abertura que a partida está jogando, ou `null`. */
export function useOpeningName(moves: readonly Move[], color: Color): NomeDaAbertura | null {
  const openings = useAllOpenings()
  const index = useMemo(() => (openings ? indiceDeAberturas(openings) : null), [openings])
  return useMemo(() => {
    if (!index) return null
    const fens: string[] = []
    let position = startPosition()
    for (const move of moves) {
      const played = tryUci(position, move.uci)
      if (!played.ok) break
      position = played.pos
      fens.push(position.fen)
    }
    return nomeNaPartida(index, fens, color)
  }, [index, moves, color])
}
