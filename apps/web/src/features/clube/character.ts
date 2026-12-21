import type { CharacterPiece } from '../../ui/Pip/characters'

const BY_ICON: Record<string, CharacterPiece> = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
  crown: 'q',
}
const ORDER: CharacterPiece[] = ['p', 'n', 'b', 'r', 'q', 'k']

/** O personagem de uma lição na figurinha: o da peça do ícone; sem peça, o elenco em rodízio. */
export function characterOf(icon: string, index: number): CharacterPiece {
  return BY_ICON[icon] ?? (ORDER[index % ORDER.length] as CharacterPiece)
}
