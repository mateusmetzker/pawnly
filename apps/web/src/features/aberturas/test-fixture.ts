import { type Content, ContentError, validateOpenings } from '@pawnly/content'
import { type Opening, type OpeningVariation, startTraining } from '@pawnly/core'
import { comFalas } from '../../../../../packages/content/scripts/roteiro-abertura'
import { fixtureContent } from '../../test/fixture-content'

/**
 * Aberturas fixas dos testes de tela: linhas curtas, que não mudam quando o
 * repertório de verdade cresce. Os testes podem citar nomes e textos daqui.
 *
 * - `italiana`: Brancas, 3 variações, todas terminam num lance da pessoa;
 * - `siciliana`: Pretas, 2 variações (a CPU abre o jogo);
 * - `londres`: Brancas, 1 variação só, que termina num lance da CPU.
 */
type Node = [san: string, why: string]
type Raw = Parameters<typeof comFalas>[0]['variations'][number]

function variation(id: string, name: string, tip: string, nodes: Node[], extra: Partial<Raw> = {}): Raw {
  return {
    id,
    name,
    weight: 1,
    tip,
    keyIdeas: [`Primeira ideia de ${name}`, `Segunda ideia de ${name}`],
    reviewedBy: 'revisão automática',
    line: nodes.map(([san, why]) => ({ san, why })),
    ...extra,
  }
}

const ITALIAN_TRUNK: Node[] = [
  ['e4', 'O peão vai a e4 e ocupa o centro.'],
  ['e5', 'As Pretas respondem com o peão em e5 e disputam o centro.'],
  ['Nf3', 'O cavalo salta para f3 e ataca o peão de e5.'],
  ['Nc6', 'O cavalo de c6 defende o peão de e5.'],
  ['Bc4', 'O bispo vai a c4 e mira f7, o ponto mais fraco das Pretas.'],
]

const RAW: Parameters<typeof comFalas>[0][] = [
  {
    id: 'italiana',
    name: 'Abertura Italiana',
    color: 'white',
    level: 'Iniciante',
    summary: 'Desenvolve rápido e mira f7.',
    variations: [
      variation('giuoco-piano', 'Giuoco Piano', 'o caminho mais clássico', [
        ...ITALIAN_TRUNK,
        ['Bc5', 'O bispo vai a c5 e mira f2. É o lance que define o Giuoco Piano.'],
        ['c3', 'O peão em c3 prepara o avanço no centro.'],
      ]),
      variation('dois-cavalos', 'Dois Cavalos', 'um jogo mais agudo', [
        ...ITALIAN_TRUNK,
        ['Nf6', 'O cavalo vai a f6 e ataca e4. É o lance que define os Dois Cavalos.'],
        ['d3', 'O peão em d3 defende e4 com calma.'],
      ]),
      variation('hungara', 'Húngara', 'uma posição calma e sólida', [
        ...ITALIAN_TRUNK,
        ['Be7', 'O bispo vai a e7, uma casa modesta. É o lance que define a Húngara.'],
        ['d4', 'O peão avança a d4 e toma o centro.'],
      ]),
    ],
  },
  {
    id: 'siciliana',
    name: 'Defesa Siciliana',
    color: 'black',
    level: 'Intermediário',
    summary: 'As Pretas lutam pelo centro pelo flanco.',
    variations: [
      variation('aberta', 'Aberta', 'o teste mais exigente', [
        ['e4', 'As Brancas abrem com o peão em e4.'],
        ['c5', 'O peão vai a c5 e disputa d4 pelo flanco.'],
        ['Nf3', 'O cavalo vai a f3 e prepara a abertura do centro. É o caminho da Aberta.'],
        ['d6', 'O peão em d6 controla e5.'],
      ]),
      variation('alapin', 'Alapin', 'as Brancas preparam o centro com c3', [
        ['e4', 'As Brancas abrem com o peão em e4.'],
        ['c5', 'O peão vai a c5 e disputa d4 pelo flanco.'],
        ['c3', 'O peão em c3 prepara o centro. É o lance da Alapin.'],
        ['Nf6', 'O cavalo vai a f6 e ataca e4.'],
      ]),
    ],
  },
  {
    id: 'londres',
    name: 'Sistema Londres',
    color: 'white',
    level: 'Iniciante',
    summary: 'Um esquema só contra quase tudo.',
    variations: [
      variation('principal', 'Linha principal', 'o mesmo plano contra quase tudo', [
        ['d4', 'O peão vai a d4 e ocupa o centro.'],
        ['d5', 'As Pretas respondem com o peão em d5.'],
        ['Bf4', 'O bispo vai a f4 antes de o peão de e2 avançar.'],
        ['Nf6', 'O cavalo vai a f6 e controla e4.'],
      ]),
    ],
  },
]

const OPENINGS: Opening[] = RAW.map(comFalas)

const problems = validateOpenings(OPENINGS)
if (problems.length > 0) throw new ContentError(problems)

/** O conteúdo fixo dos testes de tela, com as aberturas acima. */
export function openingsContent(): Content {
  return { ...fixtureContent(), openings: OPENINGS }
}

export function fixtureOpening(id: string): Opening {
  const found = OPENINGS.find((opening) => opening.id === id)
  if (!found) throw new Error(`a abertura ${id} não está nos testes`)
  return found
}

export function fixtureVariation(openingId: string, variationId: string): OpeningVariation {
  const found = fixtureOpening(openingId).variations.find((item) => item.id === variationId)
  if (!found) throw new Error(`a variação ${variationId} não está nos testes`)
  return found
}

/** Os lances da linha em UCI, tirados do core: é o que a pessoa (ou a CPU) joga em cada vez. */
export function ucisOf(opening: Opening, line: OpeningVariation): string[] {
  const training = startTraining(opening.color, line)
  if (!training) throw new Error(`a linha ${line.id} não é legal`)
  return training.moves.map((move) => move.uci)
}
