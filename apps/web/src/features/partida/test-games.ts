/**
 * Partidas inteiras para os testes da tela, em UCI desde a posição inicial.
 * Cada uma chega a um fim diferente (PLY-04); os testes guardam a partida sem
 * o último lance e jogam esse lance na tela.
 */

function game(text: string): string[] {
  return text.trim().split(/\s+/)
}

/** Mate do pastor: as brancas dão mate no quarto lance. */
export const SCHOLAR_MATE = game('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7')

/** Mate do louco: as pretas dão mate no segundo lance. */
export const FOOL_MATE = game('f2f3 e7e5 g2g4 d8h4')

/** Afogamento em 10 lances (Sam Loyd): depois de 10. De6 as pretas não têm lance e não estão em xeque. */
export const STALEMATE = game(`
  e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6
  c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6
`)

/** Os cavalos saem e voltam duas vezes: a posição inicial ocorre pela terceira vez. */
export const THREEFOLD = game('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')

/** 100 meios-lances sem captura nem lance de peão, sem repetir posição três vezes: o último é das pretas. */
export const FIFTY_MOVES = game(`
  b1a3 g8f6 a3b5 f6e4 g1f3 e4g5 b5c3 g5e4 c3d5 e4f6
  f3h4 f6h5 d5e3 h5f4 h4f3 f4h5 f3g5 h8g8 e3d5 h5f4
  a1b1 f4e6 b1a1 b8a6 g5f3 a6c5 d5b6 c5b3 b6a4 e6d4
  f3g5 a8b8 a1b1 b3a5 g5h3 b8a8 h3f4 a5c4 f4h3 c4d6
  h3g5 d4b3 a4c5 g8h8 g5e6 d6f5 c5e4 b3c5 e4g5 f5d6
  g5f3 c5e4 f3e5 h8g8 h1g1 e4c5 e5d3 d6b5 d3f4 c5a4
  g1h1 a8b8 f4d3 b8a8 d3c5 b5a3 h1g1 a3b5 b1a1 a4b6
  e6d4 b5d6 g1h1 g8h8 h1g1 d6e4 d4b3 b6c4 a1b1 c4d6
  b3a1 e4g3 c5a6 d6b5 a6b4 b5d4 b4d3 d4c6 d3e5 h8g8
  a1b3 g3e4 b3c5 e4c3 e5c4 a8b8 c5d3 c6a5 d3e5 g8h8
`)

/** Capturas até sobrar rei e cavalo contra rei: o último lance, das brancas, é Rxc2. */
export const INSUFFICIENT_MATERIAL = game(`
  b1a3 b7b5 a3b5 c8b7 b5c7 d8c7 g1h3 c7h2 h1h2 b7g2
  h2g2 g8f6 g2g7 f8g7 e2e4 f6e4 d1e2 g7b2 c1b2 e4d2
  e2e7 e8e7 b2h8 d2f1 e1f1 f7f6 h8f6 e7f6 h3g5 f6g5
  f2f4 g5f4 f1e2 b8c6 a1h1 c6b8 h1h7 b8a6 h7d7 a6b8
  d7a7 a8a7 e2d3 a7a2 d3c4 a2c2 c4d3 f4f5 d3c2
`)
