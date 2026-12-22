/**
 * Confere as linhas das aberturas novas com o Stockfish: `node --import tsx
 * packages/content/scripts/conferir-linhas.ts`. O motor é o comando de `STOCKFISH` (padrão:
 * `stockfish`). Escreve `data/stockfish.json` com a perda de cada lance, dos dois lados, contra o
 * melhor lance em profundidade 20, e sai 1 se algum lance perde 1,0 peão ou mais.
 */
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { DATA_DIR, loadContent } from '../src/load'
import { lancesConferidos, PROFUNDIDADE, REGUA } from './linhas'

const [comando = 'stockfish', ...args] = (process.env.STOCKFISH ?? 'stockfish').split(' ')
const PROCESSOS = Number(process.env.PROCESSOS ?? 4)

/** Um motor que avalia uma posição por vez, em centipeões para quem joga. */
function motor() {
  const processo = spawn(comando, args, { stdio: ['pipe', 'pipe', 'inherit'] })
  const linhas = createInterface({ input: processo.stdout })
  let nome = ''
  return {
    nome: () => nome,
    avaliar(fen: string): Promise<number> {
      return new Promise((resolve) => {
        let nota = 0
        const ouvir = (linha: string) => {
          if (linha.startsWith('id name ')) nome = linha.slice(8)
          const achou = / score (cp|mate) (-?\d+)/.exec(linha)
          if (achou) {
            const valor = Number(achou[2])
            nota = achou[1] === 'cp' ? valor : Math.sign(valor) * (100_000 - Math.abs(valor))
          }
          if (linha.startsWith('bestmove')) {
            linhas.off('line', ouvir)
            resolve(nota)
          }
        }
        linhas.on('line', ouvir)
        // `ucinewgame` limpa a tabela: a nota de uma posição não depende da ordem em que foi pedida.
        processo.stdin.write(`uci\nucinewgame\nposition fen ${fen}\ngo depth ${PROFUNDIDADE}\n`)
      })
    },
    fechar: () => processo.stdin.end('quit\n'),
  }
}

const lances = lancesConferidos(loadContent().openings)
const posicoes = [...new Set(lances.flatMap((l) => [l.antes, l.depois]))]
console.log(`${lances.length} lances, ${posicoes.length} posições, profundidade ${PROFUNDIDADE}`)

const notas = new Map<string, number>()
const fila = [...posicoes]
let nomeDoMotor = ''
await Promise.all(
  Array.from({ length: PROCESSOS }, async () => {
    const um = motor()
    for (let fen = fila.shift(); fen; fen = fila.shift()) {
      notas.set(fen, await um.avaliar(fen))
      if (notas.size % 50 === 0) console.log(`${notas.size}/${posicoes.length}`)
    }
    nomeDoMotor ||= um.nome()
    um.fechar()
  }),
)

const perdas: Record<string, number> = {}
const reprovados: string[] = []
for (const lance of lances) {
  // a nota depois do lance é do adversário: vira o sinal
  const perda = Math.max(0, (notas.get(lance.antes) as number) + (notas.get(lance.depois) as number)) / 100
  perdas[lance.chave] = perda
  if (perda >= REGUA) reprovados.push(`${lance.onde} ${lance.san}: perde ${perda.toFixed(2)}`)
}
writeFileSync(
  join(DATA_DIR, 'stockfish.json'),
  `${JSON.stringify({ motor: nomeDoMotor, profundidade: PROFUNDIDADE, perdas }, null, 2)}\n`,
)
console.log(reprovados.length ? [...new Set(reprovados)].join('\n') : 'nenhum lance reprovado')
process.exit(reprovados.length ? 1 : 0)
