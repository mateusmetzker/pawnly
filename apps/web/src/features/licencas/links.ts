/**
 * Os endereços de fora para onde a página de licenças aponta: o código-fonte e o texto da licença
 * de cada peça de terceiro. São links que a pessoa clica, nunca pedidos que a página faz. A prova
 * de PRV-01 lê esta lista e o endereço do repositório: qualquer outro de fora no build derruba o teste.
 */
export const EXTERNAL_LINKS = {
  stockfishSource: 'https://github.com/official-stockfish/Stockfish',
  stockfishBuild: 'https://github.com/nmrugg/stockfish.js',
  gpl: 'https://www.gnu.org/licenses/gpl-3.0.html',
  lichessPuzzles: 'https://database.lichess.org/#puzzles',
  cc0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  bricolageSource: 'https://github.com/ateliertriay/bricolage',
  figtreeSource: 'https://github.com/erikdkennedy/figtree',
  piecesSource: 'https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces',
  ofl: 'https://openfontlicense.org',
} as const

/** O texto da GPL que acompanha o motor, servido pelo próprio app junto com ele. */
export const ENGINE_LICENSE_PATH = '/engine/Copying.txt'
