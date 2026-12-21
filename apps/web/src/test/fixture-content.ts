import { type Content, ContentError, validateLessons } from '@pawnly/content'

/**
 * Conteúdo fixo dos testes de tela: uma trilha com duas lições no Iniciante e
 * uma no Intermediário. Não muda quando o conteúdo de verdade cresce; por isso
 * os testes podem citar títulos, passos e textos daqui sem quebrar em outro
 * slice. O conteúdo de verdade é provado em `packages/content` e no e2e.
 */
const FIXTURE: Content = {
  trail: {
    levels: [
      { id: 'iniciante', title: 'Iniciante', lessons: ['o-peao', 'o-cavalo'] },
      { id: 'intermediario', title: 'Intermediário', lessons: ['a-torre'] },
      { id: 'avancado', title: 'Avançado', lessons: [] },
    ],
  },
  lessons: {
    'o-peao': {
      id: 'o-peao',
      title: 'O peão',
      minutes: 3,
      icon: 'pawn',
      steps: [
        {
          fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
          instruction:
            'O peão anda para frente. No primeiro lance dele, pode andar duas casas. Leve o peão de e2 para e4.',
          expected: ['e2e4'],
          hint: 'Toque no peão em e2 e depois na casa e4, duas casas à frente.',
          success: 'Isso! No primeiro lance o peão pode andar duas casas.',
        },
        {
          fen: '4k3/8/8/8/4P3/8/8/4K3 w - - 0 1',
          instruction:
            'Depois do primeiro lance, o peão anda uma casa por vez, sempre para frente. Avance o peão de e4 para e5.',
          expected: ['e4e5'],
          hint: 'O peão não volta nem anda de lado: leve de e4 para e5.',
          success: 'Boa! Agora é uma casa por vez, sempre para frente.',
        },
        {
          fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
          instruction: 'O peão captura na diagonal, uma casa à frente. Capture o peão preto em d5.',
          expected: ['e4d5'],
          hint: 'Para capturar, o peão vai uma casa na diagonal: de e4 para d5.',
          success: 'Muito bem, o peão captura na diagonal!',
        },
        {
          fen: '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1',
          instruction:
            'Quando chega à última fileira, o peão é promovido e vira outra peça. Avance até e8 e escolha a dama.',
          expected: ['e7e8q'],
          hint: 'Leve o peão de e7 para e8 e escolha a dama, a peça mais forte.',
          success: 'Promovido! O peão virou dama.',
        },
      ],
    },
    'o-cavalo': {
      id: 'o-cavalo',
      title: 'O cavalo',
      minutes: 4,
      icon: 'knight',
      steps: [
        {
          fen: '4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1',
          instruction: 'Salte em L. Leve o cavalo de g1 para f3 e ataque o peão preto.',
          expected: ['g1f3'],
          hint: 'Quase lá, pense em dois passos para frente e um para o lado.',
          success: 'Muito bem, o cavalo ataca o peão em e5!',
        },
        {
          fen: '4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1',
          instruction: 'O cavalo captura do mesmo jeito que anda: em L. Capture o peão preto em e5.',
          expected: ['f3e5'],
          hint: 'De f3, o L que chega em e5 é dois passos para frente e um para o lado.',
          success: 'Capturou! O cavalo toma a peça da casa onde pousa.',
        },
        {
          fen: '4k3/8/8/8/8/8/8/N3K3 w - - 0 1',
          instruction: 'Na borda o cavalo tem poucas casas. Traga o cavalo de a1 para b3, mais perto do centro.',
          expected: ['a1b3'],
          hint: 'Do canto só há duas casas. A pedida é b3: dois passos para frente e um para o lado.',
          success: 'Isso! No centro o cavalo alcança muito mais casas.',
        },
        {
          fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
          instruction: 'Garfo: o cavalo ataca duas peças de uma vez. Leve o cavalo a c7 e ataque o rei e a torre.',
          expected: ['d5c7'],
          hint: 'Procure a casa de onde o cavalo ataca o rei em e8 e a torre em a8 ao mesmo tempo.',
          success: 'Garfo! O rei sai do xeque e a torre fica para o cavalo.',
        },
      ],
    },
    'a-torre': {
      id: 'a-torre',
      title: 'A torre',
      minutes: 5,
      icon: 'shield',
      steps: [
        {
          fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
          instruction: 'A torre anda em linha reta. Leve a torre de a1 para a8 e dê xeque.',
          expected: ['a1a8'],
          hint: 'Suba com a torre pela coluna a até a última casa.',
          success: 'Xeque! A torre domina a fileira inteira.',
        },
        {
          fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
          instruction: 'Agora pela fileira: leve a torre de a1 para d1.',
          expected: ['a1d1'],
          hint: 'A torre também anda para o lado: de a1 até d1.',
          success: 'Boa! Coluna ou fileira, a torre vai longe.',
        },
        {
          fen: '4k3/8/8/8/8/8/p7/R3K3 w - - 0 1',
          instruction: 'A torre captura a peça que estiver no caminho. Capture o peão em a2.',
          expected: ['a1a2'],
          hint: 'O peão está logo acima da torre, na casa a2.',
          success: 'Capturou! A torre para na casa da peça que toma.',
        },
      ],
    },
  },
  openings: [],
  puzzles: [],
}

const problems = validateLessons(FIXTURE.trail, Object.values(FIXTURE.lessons))
if (problems.length > 0) throw new ContentError(problems)

export function fixtureContent(): Content {
  return FIXTURE
}
