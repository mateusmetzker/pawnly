import { type Move, type Position, replay, startPosition, tryUci, turnOf } from '../chess/position'
import type { EventPayload, GameEndReason, GameResult } from '../contract/events'
import type { GameDoc } from '../contract/game'
import type { Color } from '../contract/primitives'
import { type Rng, uuidV4 } from '../random'
import { levelInfo } from './levels'
import { type Outcome, outcome } from './outcome'

/**
 * Partida contra o computador (PLY-01..PLY-10).
 *
 * O que se guarda é o `GameDoc`: a lista de lances desde a posição inicial. A
 * posição nunca é guardada; `openGame` a refaz passando cada lance por
 * `tryMove` (N1), e uma partida salva com lance ilegal não abre.
 */

export interface GameFinish {
  /** Do ponto de vista da pessoa. */
  result: GameResult
  reason: GameEndReason
}

/** Uma partida aberta: o documento e o que se tira dele. */
export interface Game {
  readonly doc: GameDoc
  readonly pos: Position
  /** Os lances jogados, na ordem; a tela os lista com `sanPtBr`. */
  readonly moves: readonly Move[]
  /** `null` enquanto a partida está em andamento. */
  readonly finish: GameFinish | null
}

export interface NewGameOptions {
  /** Nível da CPU, de 1 a 8. */
  level: number
  color: Color | 'random'
  /** O ajuste "Permitir voltar lance" do aparelho. */
  allowTakeback: boolean
  now: Date | number
}

function iso(now: Date | number): string {
  return (now instanceof Date ? now : new Date(now)).toISOString()
}

/** O resultado de uma posição encerrada, do ponto de vista da pessoa. `null` se a posição não encerra a partida. */
export function resultFor(doc: GameDoc, end: Outcome): GameFinish | null {
  if (!end.over) return null
  const result: GameResult = end.winner === null ? 'draw' : end.winner === doc.humanColor ? 'win' : 'loss'
  return { result, reason: end.reason }
}

/** Partida encerrada sem a posição acabar só acontece de um jeito: a pessoa desistiu (PLY-05). */
function finishOf(doc: GameDoc, pos: Position): GameFinish | null {
  return resultFor(doc, outcome(pos)) ?? (doc.status === 'finished' ? { result: 'loss', reason: 'resignation' } : null)
}

/** Começa uma partida na posição inicial. `random` sorteia a cor da pessoa (PLY-01). */
export function newGame(options: NewGameOptions, rng: Rng): Game {
  const humanColor: Color = options.color === 'random' ? (rng() < 0.5 ? 'white' : 'black') : options.color
  const doc: GameDoc = {
    gameId: uuidV4(rng),
    status: 'in_progress',
    level: levelInfo(options.level).level,
    humanColor,
    allowTakeback: options.allowTakeback,
    moves: [],
    updatedAt: iso(options.now),
  }
  return { doc, pos: startPosition(), moves: [], finish: null }
}

/**
 * Abre uma partida salva: refaz a posição lance a lance (PLY-08). Devolve
 * `null` quando algum lance guardado é ilegal; a tela então trata como "sem
 * partida salva". Posição que já encerra a partida abre como encerrada.
 */
export function openGame(doc: GameDoc): Game | null {
  const replayed = replay(startPosition(), doc.moves)
  if (!replayed.ok) return null
  const finish = finishOf(doc, replayed.pos)
  const status = finish === null ? 'in_progress' : 'finished'
  return { doc: status === doc.status ? doc : { ...doc, status }, pos: replayed.pos, moves: replayed.moves, finish }
}

/** A vez é da pessoa e a partida está em andamento. */
export function humanToMove(game: Game): boolean {
  return game.finish === null && turnOf(game.pos) === game.doc.humanColor
}

export type PlayResult = { ok: true; game: Game; move: Move } | { ok: false; reason: 'illegal' | 'finished' }

/**
 * Joga um lance, da pessoa ou da CPU. Ilegal: a partida fica como estava
 * (PLY-02). Se a nova posição encerra a partida, ela já volta encerrada, com
 * o resultado e o motivo (PLY-04).
 */
export function playMove(game: Game, uci: string, now: Date | number): PlayResult {
  if (game.finish !== null) return { ok: false, reason: 'finished' }
  const tried = tryUci(game.pos, uci)
  if (!tried.ok) return { ok: false, reason: 'illegal' }
  const finish = resultFor(game.doc, outcome(tried.pos))
  const doc: GameDoc = {
    ...game.doc,
    status: finish === null ? 'in_progress' : 'finished',
    moves: [...game.doc.moves, tried.move.uci],
    updatedAt: iso(now),
  }
  return { ok: true, move: tried.move, game: { doc, pos: tried.pos, moves: [...game.moves, tried.move], finish } }
}

/** Quantos lances a pessoa já fez. */
function humanPlies(game: Game): number {
  const total = game.doc.moves.length
  return game.doc.humanColor === 'white' ? Math.ceil(total / 2) : Math.floor(total / 2)
}

/** Dá para voltar: o ajuste está ligado, a partida está em andamento e a pessoa já jogou (PLY-06). */
export function canTakeback(game: Game): boolean {
  return game.doc.allowTakeback && game.finish === null && humanPlies(game) > 0
}

/**
 * Volta o último par de lances: o lance da pessoa e a resposta da CPU. Se a
 * CPU ainda não respondeu, volta só o lance da pessoa. Em qualquer caso a vez
 * volta a ser da pessoa. Quando não dá para voltar, devolve a mesma partida.
 */
export function takeback(game: Game, now: Date | number): Game {
  if (!canTakeback(game)) return game
  const undo = humanToMove(game) ? 2 : 1
  const doc: GameDoc = { ...game.doc, moves: game.doc.moves.slice(0, -undo), updatedAt: iso(now) }
  return openGame(doc) ?? game
}

/** Desistir encerra a partida como derrota (PLY-05). Partida já encerrada fica como está. */
export function resign(game: Game, now: Date | number): Game {
  if (game.finish !== null) return game
  const doc: GameDoc = { ...game.doc, status: 'finished', updatedAt: iso(now) }
  return { ...game, doc, finish: { result: 'loss', reason: 'resignation' } }
}

/** Troca o nível da CPU a partir do próximo lance dela. */
export function setLevel(game: Game, level: number, now: Date | number): Game {
  const next = levelInfo(level).level
  if (game.finish !== null || next === game.doc.level) return game
  return { ...game, doc: { ...game.doc, level: next, updatedAt: iso(now) } }
}

/**
 * Aplica à partida o ajuste "Permitir voltar lance" do aparelho em que ela
 * está aberta (DA-14). Não mexe em `updatedAt`: abrir a partida num aparelho
 * com outro ajuste não a torna a cópia mais nova (DA-22).
 */
export function setAllowTakeback(game: Game, allowTakeback: boolean): Game {
  if (game.doc.allowTakeback === allowTakeback) return game
  return { ...game, doc: { ...game.doc, allowTakeback } }
}

/** O payload de `game.finished` de uma partida encerrada (PLY-10); `null` enquanto ela está em andamento. */
export function finishedPayload(game: Game): EventPayload<'game.finished'> | null {
  if (game.finish === null) return null
  return {
    gameId: game.doc.gameId,
    level: game.doc.level,
    color: game.doc.humanColor,
    result: game.finish.result,
    reason: game.finish.reason,
    plies: game.doc.moves.length,
  }
}
