/** Os lances das linhas que o Stockfish confere: os das defesas contra 1.d4 e das "Contra a". */
import { type Opening, startPosition, trySan } from '@pawnly/core'

export const ABERTURAS_CONFERIDAS = [
  'gambito-da-dama-recusado',
  'eslava',
  'india-do-rei',
  'contra-siciliana',
  'contra-francesa',
  'contra-caro-kann',
]
export const PROFUNDIDADE = 20
/** Um lance que perde isto ou mais, em peões, reprova a linha. */
export const REGUA = 1

export function lancesConferidos(openings: readonly Opening[]) {
  return openings
    .filter((opening) => ABERTURAS_CONFERIDAS.includes(opening.id))
    .flatMap((opening) =>
      opening.variations.flatMap((variation) => {
        let position = startPosition()
        return variation.line.map((node, i) => {
          const feito = trySan(position, node.san)
          if (!feito.ok) throw new Error(`${opening.id}/${variation.id}: ${node.san} é ilegal`)
          const antes = position.fen
          position = feito.pos
          return {
            onde: `${opening.id}/${variation.id}#${i + 1}`,
            san: node.san,
            antes,
            depois: position.fen,
            chave: `${antes} ${node.san}`,
          }
        })
      }),
    )
}
