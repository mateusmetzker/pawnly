import {
  type Color,
  CPU_MIN_THINK_MS,
  describeMove,
  finishedPayload,
  type Game,
  type GameDoc,
  humanToMove,
  type Move,
  newGame,
  openGame,
  parseTypedMove,
  playMove,
  resign,
  setAllowTakeback,
  setLevel,
  takeback,
  tryUci,
} from '@pawnly/core'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createEngine, type Engine } from '../../lib/engine'
import { t } from '../../lib/i18n'
import { useSettings } from '../../lib/settings'
import { play, RESULT_SOUND } from '../../lib/sound'
import { appendEvent, cryptoRng, gameDoc, useStoreStatus } from '../../lib/store'

/**
 * A partida contra o computador, do ponto de vista da tela: carrega a partida
 * salva, joga os lances da pessoa pelo core, pede os da CPU ao motor e grava o
 * documento depois de cada lance (PLY-08). As regras são todas do core; aqui
 * só há a ordem das coisas.
 */

export type Phase = 'loading' | 'empty' | 'setup' | 'playing' | 'finished'
export type ColorChoice = Color | 'random'

export type Notice =
  | { kind: 'start' | 'resumed' | 'thinking' | 'takeback' | 'illegal' | 'unreadable' | 'hintPending' }
  | { kind: 'cpuMoved' | 'hint'; move: Move }

export interface GameController {
  phase: Phase
  /** A partida na tela, já com o ajuste "Permitir voltar lance" do aparelho. */
  game: Game | null
  /** A partida anterior, para a escolha de cor e nível começar por ela. */
  last: GameDoc | null
  notice: Notice
  /** O lance que a dica aponta. */
  hint: Move | null
  /** A CPU está pensando. */
  thinking: boolean
  hinting: boolean
  /** O motor não carregou ou não respondeu (PLY-09). */
  engineFailed: boolean
  confirmingResign: boolean
  /** A frase do último lance, para o leitor de tela. */
  announcement: string
  /** A sequência de dias depois de a partida contar; `null` se o evento não pôde ser guardado. */
  streak: number | null
  openSetup(): void
  start(color: ColorChoice, level: number): void
  attempt(uci: string): boolean
  typed(text: string): boolean
  refuse(): void
  askHint(): void
  back(): void
  askResign(): void
  cancelResign(): void
  confirmResign(): void
  changeLevel(level: number): void
  retry(): void
}

/** Troca o motor por um novo, ainda por carregar. A falha de carga aparece quando a tela precisar dele. */
function replaceEngine(slot: { current: Engine | null }): void {
  slot.current?.dispose()
  const created = createEngine()
  slot.current = created
  created.init().catch(() => undefined)
}

export function useGame(): GameController {
  const { ready } = useStoreStatus()
  const { allowTakeback } = useSettings()
  const [phase, setPhase] = useState<Phase>('loading')
  const [stored, setStored] = useState<Game | null>(null)
  const [last, setLast] = useState<GameDoc | null>(null)
  const [notice, setNotice] = useState<Notice>({ kind: 'start' })
  const [hint, setHint] = useState<Move | null>(null)
  const [hinting, setHinting] = useState(false)
  const [failure, setFailure] = useState<'move' | 'hint' | null>(null)
  const [confirmingResign, setConfirmingResign] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [streak, setStreak] = useState<number | null>(null)

  const engine = useRef<Engine | null>(null)
  const hintRequest = useRef<AbortController | null>(null)
  const saving = useRef<Promise<void>>(Promise.resolve())
  const alive = useRef(true)

  // O ajuste é do aparelho (DA-14): vale para a partida aberta nele, mesmo que tenha mudado depois de ela começar.
  const game = useMemo(() => (stored ? setAllowTakeback(stored, allowTakeback) : null), [stored, allowTakeback])

  /** Grava o documento, um de cada vez e na ordem dos lances. */
  const save = (doc: GameDoc): Promise<void> => {
    saving.current = saving.current.then(() => gameDoc.save(doc)).catch(() => undefined)
    return saving.current
  }

  /** Depois de uma falha o motor não volta: quem segue em frente ganha um novo. */
  const recoverEngine = () => {
    if (failure === null) return
    replaceEngine(engine)
    setFailure(null)
  }

  const dropHint = () => {
    hintRequest.current?.abort()
    hintRequest.current = null
    setHinting(false)
    setHint(null)
  }

  // O motor (e o worker) nasce com a tela, para o primeiro lance caber no tempo (PLY-03), e morre com ela.
  useEffect(() => {
    alive.current = true
    replaceEngine(engine)
    return () => {
      alive.current = false
      hintRequest.current?.abort()
      engine.current?.dispose()
      engine.current = null
    }
  }, [])

  // A partida salva do dono atual: retomada na mesma posição, ou nenhuma (PLY-08).
  useEffect(() => {
    if (!ready) return
    let current = true
    const show = (doc: GameDoc | null) => {
      if (!current) return
      const opened = doc ? openGame(doc) : null
      if (opened === null) {
        // Sem partida, ou partida que não refaz (lance ilegal no documento): começa do vazio.
        setPhase('empty')
      } else if (opened.finish !== null) {
        setLast(opened.doc)
        setPhase('setup')
      } else {
        setStored(opened)
        setNotice({ kind: 'resumed' })
        setPhase('playing')
      }
    }
    gameDoc.load().then(show, () => show(null))
    return () => {
      current = false
    }
  }, [ready])

  /** A partida acabou: conta a atividade do dia, grava o documento encerrado e só então mostra o resultado. */
  const finish = async (ended: Game) => {
    if (ended.finish) play(RESULT_SOUND[ended.finish.result])
    const payload = finishedPayload(ended)
    let days: number | null = null
    try {
      if (payload) days = (await appendEvent('game.finished', payload)).snapshot.streak.current
    } catch {
      // O resultado aparece do mesmo jeito, com o aviso de que não foi guardado.
    }
    await save(ended.doc)
    if (!alive.current) return
    setStreak(days)
    setPhase('finished')
  }

  /** Um lance aceito pelo core, da pessoa ou da CPU. */
  const commit = (next: Game, move: Move) => {
    dropHint()
    setStored(next)
    setAnnouncement(describeMove(move))
    if (next.finish !== null) void finish(next)
    else void save(next.doc)
  }

  const thinking =
    phase === 'playing' && game !== null && game.finish === null && !humanToMove(game) && failure === null

  const onCpuReply = useEffectEvent((from: Game, uci: string) => {
    const played = playMove(from, uci, new Date())
    // Lance do motor que o core recusa não entra no tabuleiro: conta como falha do motor (N1).
    if (!played.ok) {
      setFailure('move')
      return
    }
    setNotice({ kind: 'cpuMoved', move: played.move })
    commit(played.game, played.move)
  })
  const onCpuFailure = useEffectEvent(() => setFailure('move'))

  // A vez da CPU: pede o lance ao motor no nível da partida. Qualquer mudança na partida cancela o pedido (PLY-06).
  useEffect(() => {
    if (!thinking || game === null || engine.current === null) return
    const request = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const thought = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, CPU_MIN_THINK_MS)
    })
    Promise.all([
      engine.current.bestMove({ fen: game.pos.fen, level: game.doc.level, signal: request.signal }),
      thought,
    ]).then(
      ([{ uci }]) => {
        if (!request.signal.aborted) onCpuReply(game, uci)
      },
      () => {
        if (!request.signal.aborted) onCpuFailure()
      },
    )
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [thinking, game])

  const requestHint = (from: Game) => {
    if (engine.current === null) return
    const request = new AbortController()
    hintRequest.current = request
    setHinting(true)
    setHint(null)
    setNotice({ kind: 'hintPending' })
    engine.current.hint({ fen: from.pos.fen, signal: request.signal }).then(
      ({ uci }) => {
        if (request.signal.aborted) return
        setHinting(false)
        const tried = tryUci(from.pos, uci)
        if (!tried.ok) {
          setFailure('hint')
          return
        }
        setHint(tried.move)
        setNotice({ kind: 'hint', move: tried.move })
      },
      () => {
        if (request.signal.aborted) return
        setHinting(false)
        setFailure('hint')
      },
    )
  }

  const playing = phase === 'playing' && game !== null && game.finish === null
  const myTurn = playing && humanToMove(game)

  const attempt = (uci: string): boolean => {
    if (!myTurn) return false
    const played = playMove(game, uci, new Date())
    if (!played.ok) {
      setNotice({ kind: 'illegal' })
      return false
    }
    // A dica falhou e a pessoa seguiu jogando: a resposta da CPU vai para um motor novo.
    recoverEngine()
    setNotice({ kind: 'thinking' })
    commit(played.game, played.move)
    return true
  }

  return {
    phase,
    game,
    last,
    notice,
    hint,
    thinking,
    hinting,
    engineFailed: failure !== null,
    confirmingResign,
    announcement,
    streak,
    openSetup() {
      if (stored !== null) setLast(stored.doc)
      setPhase('setup')
    },
    start(color, level) {
      recoverEngine()
      const created = newGame({ level, color, allowTakeback, now: new Date() }, cryptoRng)
      dropHint()
      setConfirmingResign(false)
      setAnnouncement('')
      setStreak(null)
      setStored(created)
      setNotice({ kind: 'start' })
      setPhase('playing')
      play('inicio')
      void save(created.doc)
    },
    attempt,
    typed(text) {
      if (!myTurn) return false
      const parsed = parseTypedMove(text, game.pos)
      if (!parsed.ok) {
        if (parsed.reason === 'illegal') play('ilegal')
        setNotice({ kind: parsed.reason })
        return false
      }
      return attempt(parsed.move.uci)
    },
    refuse() {
      if (myTurn) setNotice({ kind: 'illegal' })
    },
    askHint() {
      if (myTurn && !hinting && failure === null) requestHint(game)
    },
    back() {
      if (!playing) return
      const undone = takeback(game, new Date())
      if (undone === game) return
      dropHint()
      recoverEngine()
      setStored(undone)
      setNotice({ kind: 'takeback' })
      setAnnouncement(t('partida.takebackDone'))
      void save(undone.doc)
    },
    askResign() {
      if (playing) setConfirmingResign(true)
    },
    cancelResign() {
      setConfirmingResign(false)
    },
    confirmResign() {
      if (!playing) return
      const ended = resign(game, new Date())
      dropHint()
      recoverEngine()
      setConfirmingResign(false)
      setStored(ended)
      void finish(ended)
    },
    changeLevel(level) {
      if (!playing) return
      const changed = setLevel(game, level, new Date())
      if (changed === game) return
      setStored(changed)
      setNotice({ kind: 'start' })
      void save(changed.doc)
    },
    retry() {
      if (failure === null || !playing) return
      const failed = failure
      recoverEngine()
      if (failed === 'hint' && humanToMove(game)) requestHint(game)
    },
  }
}
