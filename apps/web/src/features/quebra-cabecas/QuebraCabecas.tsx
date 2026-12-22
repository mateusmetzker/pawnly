import './quebra-cabecas.css'
import {
  daysBetween,
  describeMove,
  isCheckmate,
  legalDests,
  OPPONENT_REPLY_MS,
  type Puzzle,
  type PuzzleOutcome,
  type PuzzleRun,
  pieceAt,
  playPuzzleMove,
  playPuzzleReply,
  puzzleOutcome,
  type Snapshot,
  type Square,
  startPuzzle,
  takePuzzleHint,
} from '@pawnly/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { hasText, t, tn } from '../../lib/i18n'
import { play } from '../../lib/sound'
import { appendEvent, useSnapshot, useStoreStatus } from '../../lib/store'
import {
  Board,
  Button,
  Card,
  Feedback,
  Icon,
  type IconName,
  IconSquare,
  ListRow,
  LoadState,
  type MoveAttempt,
  PageHeader,
  Pill,
  PipEmpty,
  PipSay,
} from '../../ui'
import { clearHelp, dropFromBatch, nextPuzzle, readHelp, saveHelp, sendToBack } from './batch'
import { addRecent, RECENT_MAX, type Recent, readRecents } from './recents'

type Said =
  | { kind: 'wrong' }
  | { kind: 'hint'; square: Square; piece: string }
  | { kind: 'solved'; outcome: PuzzleOutcome; mate: boolean; delta: number }
  | { kind: 'saveFailed' }
  | null

type View =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'none' }
  | { kind: 'error' }
  | {
      kind: 'play'
      run: PuzzleRun
      /** A casa que a dica destaca. */
      hint: Square | null
      said: Said
      /** A frase do último lance, para o leitor de tela. */
      announcement: string
    }

type Play = Extract<View, { kind: 'play' }>

const SOLVED_TEXT: Record<PuzzleOutcome, string> = {
  clean: 'quebra-cabecas.pip.solvedClean',
  retry: 'quebra-cabecas.pip.solvedRetry',
  help: 'quebra-cabecas.pip.solvedHelp',
}

const LICENSE_KEY: Record<Puzzle['license'], string> = { 'CC0-1.0': 'quebra-cabecas.licenseName.cc0' }

function whenText(localDate: string, today: string): string {
  const days = daysBetween(localDate, today)
  if (days <= 0) return t('quebra-cabecas.recent.today')
  if (days === 1) return t('quebra-cabecas.recent.yesterday')
  return t('quebra-cabecas.recent.daysAgo', { count: days })
}

/** O nome do quebra-cabeça na lista: o objetivo, o primeiro tema com nome em PT-BR, ou "Tática". */
function recentTitle(recent: Recent): string {
  if (recent.mateIn !== null) return t('quebra-cabecas.goal.mate', { moves: recent.mateIn })
  const theme = recent.themes.find((name) => hasText(`quebra-cabecas.theme.${name}`))
  return theme ? t(`quebra-cabecas.theme.${theme}`) : t('quebra-cabecas.recent.other')
}

const RECENT_ICON: Record<PuzzleOutcome, IconName | undefined> = { clean: undefined, retry: 'undo', help: 'bulb' }

/** O gráfico do rating nos últimos quebra-cabeças resolvidos neste aparelho. */
function RatingChart({ recents }: { recents: readonly Recent[] }) {
  const oldest = recents[recents.length - 1]
  if (!oldest) return null
  // Do mais antigo ao mais novo, começando no rating de antes do primeiro.
  const values = [oldest.rating - oldest.delta, ...[...recents].reverse().map((recent) => recent.rating)]
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const points = values.map((value, index) => ({
    x: Math.round((index * 200) / (values.length - 1)),
    y: span === 0 ? 24 : Math.round(40 - ((value - min) / span) * 32),
  }))
  const last = points[points.length - 1] as { x: number; y: number }
  return (
    <Card className="puzzle-chart">
      <div className="row sp">
        <h2>
          <Icon name="chart" />
          {t('quebra-cabecas.chart.title')}
        </h2>
        <span className="mut">{tn('quebra-cabecas.chart.last', recents.length)}</span>
      </div>
      <svg
        className="spark"
        viewBox="-6 -2 212 52"
        role="img"
        aria-label={tn('quebra-cabecas.chart.label', recents.length, {
          from: values[0] as number,
          to: values[values.length - 1] as number,
        })}
      >
        <polyline
          points={points.map((point) => `${point.x},${point.y}`).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={last.x} cy={last.y} r="4.5" fill="var(--cy)" stroke="var(--ink)" strokeWidth="1.5" />
      </svg>
    </Card>
  )
}

/** A lista "Recentes": o que foi resolvido neste aparelho, com a variação do rating de cada um. */
function Recents({ recents, today }: { recents: readonly Recent[]; today: string }) {
  if (recents.length === 0) return null
  return (
    <>
      <div className="sh">
        <span>
          <Icon name="clock" />
          {t('quebra-cabecas.recent.title')}
        </span>
        <span className="mut">{t('quebra-cabecas.recent.count', { count: recents.length, max: RECENT_MAX })}</span>
      </div>
      <div className="les2 one" data-testid="puzzle-recents">
        {recents.map((recent) => (
          <ListRow
            key={recent.puzzleId}
            icon={recent.mateIn !== null ? 'target' : 'knight'}
            state={recent.outcome === 'clean' ? 'done' : 'default'}
            trailing={RECENT_ICON[recent.outcome]}
            title={recentTitle(recent)}
            subtitle={t(`quebra-cabecas.recent.${recent.outcome}`, {
              delta: recent.delta,
              when: whenText(recent.localDate, today),
            })}
          />
        ))}
      </div>
    </>
  )
}

interface PuzzleBoardProps {
  view: Play
  snapshot: Snapshot
  recents: readonly Recent[]
  onAttempt: (uci: string) => void
  onHint: () => void
  onNext: () => void
  onRetrySave: () => void
}

/** Um quebra-cabeça na tela: o tabuleiro, de quem é a vez, o objetivo, as respostas do Pip e os botões. */
function PuzzleBoard({ view, snapshot, recents, onAttempt, onHint, onNext, onRetrySave }: PuzzleBoardProps) {
  const { run, said } = view
  const { puzzle } = run
  const turn = t(`core.toMove.${run.color}`)
  const goal = puzzle.goal ? t('quebra-cabecas.goal.mate', { moves: puzzle.goal.moves }) : null
  const playing = run.phase === 'your_turn'
  const solved = said?.kind === 'solved' ? said : null
  // Entre o último lance e a gravação no aparelho, o resultado ainda não conta: nada de seguir adiante.
  const saving = run.phase === 'solved' && said === null

  return (
    <div
      className="split puzzle"
      data-testid="puzzle"
      data-puzzle-id={puzzle.id}
      data-phase={run.phase}
      data-ply={run.ply}
    >
      <Board
        fen={run.pos.fen}
        orientation={run.color}
        movable={playing}
        dests={legalDests(run.pos)}
        lastMove={view.hint ? null : run.lastMove}
        highlights={view.hint ? [view.hint] : undefined}
        label={t('quebra-cabecas.board', { turn })}
        announcement={view.announcement}
        quiet={run.phase === 'solved'}
        onMoveAttempt={(attempt: MoveAttempt) => onAttempt(`${attempt.from}${attempt.to}${attempt.promotion ?? ''}`)}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={t('quebra-cabecas.title')}
          subtitle={
            <span data-testid="puzzle-task">{goal ? t('quebra-cabecas.subtitleGoal', { turn, goal }) : turn}</span>
          }
          lead={<IconSquare icon="puzzle" variant="ink" />}
          trailing={
            <Pill icon="chart">
              {t('quebra-cabecas.rating')} <b data-testid="puzzle-rating">{snapshot.puzzles.rating}</b>
              {solved ? <b data-testid="puzzle-delta">{t('quebra-cabecas.delta', { delta: solved.delta })}</b> : null}
            </Pill>
          }
        />
        <Feedback className="pre" tone="info" icon="target">
          {t(`quebra-cabecas.find.${run.color}`)}
        </Feedback>
        {solved ? (
          <PipSay mood="feliz" tone="ok">
            {t(
              solved.mate && solved.outcome === 'clean' ? 'quebra-cabecas.pip.solvedMate' : SOLVED_TEXT[solved.outcome],
            )}
          </PipSay>
        ) : null}
        {said?.kind === 'wrong' ? <PipSay mood="errou">{t('quebra-cabecas.pip.wrong')}</PipSay> : null}
        {said?.kind === 'hint' ? (
          <PipSay mood="pensando">{t('quebra-cabecas.pip.hint', { square: said.square, piece: said.piece })}</PipSay>
        ) : null}
        {said?.kind === 'saveFailed' ? (
          <Feedback tone="no" icon="shield" role="alert">
            {t('quebra-cabecas.saveFailed')}{' '}
            <Button variant="ghost" fit icon="sync" onClick={onRetrySave}>
              {t('quebra-cabecas.saveRetry')}
            </Button>
          </Feedback>
        ) : null}
        <div className="row sp mut puzzle-meta">
          <span className="row">
            <Icon name="x" />
            <span data-testid="puzzle-misses">{t('quebra-cabecas.misses', { count: run.misses })}</span>
          </span>
          <span className="row" data-testid="puzzle-source">
            <Icon name="scale" />
            {t('quebra-cabecas.source', {
              source: t(`quebra-cabecas.sourceName.${puzzle.source}`),
              license: t(LICENSE_KEY[puzzle.license]),
            })}
          </span>
        </div>
        <div className="btns">
          <Button variant="ghost" icon="bulb" disabled={!playing} onClick={onHint}>
            {t('quebra-cabecas.hint')}
          </Button>
          <Button arrow disabled={saving} onClick={onNext}>
            {t('quebra-cabecas.next')}
          </Button>
        </div>
        <RatingChart recents={recents} />
        <Recents recents={recents} today={snapshot.today} />
      </div>
    </div>
  )
}

/** Tela sem quebra-cabeça para mostrar: o Pip, uma frase que diz o porquê e uma ação (MAS-08). */
function PuzzleEmpty({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <>
      <PageHeader
        title={t('quebra-cabecas.title')}
        subtitle={t('quebra-cabecas.noneDownloaded')}
        lead={<IconSquare icon="puzzle" variant="ink" />}
      />
      <PipEmpty
        mood="pensando"
        text={text}
        action={{ label: t('quebra-cabecas.retry'), icon: 'sync', onClick: onRetry }}
      />
    </>
  )
}

/** A sessão de quebra-cabeças de um dono do banco local: carrega o próximo, julga os lances e grava o resultado. */
function PuzzleSession() {
  const snapshot = useSnapshot()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [recents, setRecents] = useState<Recent[]>([])
  const latest = useRef(snapshot)
  latest.current = snapshot
  const alive = useRef(true)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stopTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const load = useCallback(async () => {
    stopTimer()
    setView({ kind: 'loading' })
    const { rating, solvedIds } = latest.current.puzzles
    let next: View = { kind: 'error' }
    try {
      const found = await nextPuzzle(rating, solvedIds)
      if (found.kind !== 'puzzle') {
        next = { kind: found.kind }
      } else {
        const run = startPuzzle(found.puzzle)
        if (run) {
          // Erros e dica de antes continuam valendo (PUZ-03, PUZ-04).
          const help = await readHelp(found.puzzle.id)
          next = { kind: 'play', run: { ...run, ...help }, hint: null, said: null, announcement: '' }
        }
      }
    } catch {
      // Banco do aparelho fechado no meio da leitura: a tela oferece tentar de novo.
    }
    if (!alive.current) return
    setView(next)
    if (next.kind === 'play') play('inicio')
  }, [stopTimer])

  useEffect(() => {
    alive.current = true
    void readRecents().then((stored) => {
      if (alive.current) setRecents(stored)
    })
    void load()
    return () => {
      alive.current = false
      stopTimer()
    }
  }, [load, stopTimer])

  /** Grava o resultado no aparelho; só depois a tela conta o quebra-cabeça como resolvido (N2). */
  const finish = async (run: PuzzleRun) => {
    const outcome = puzzleOutcome(run)
    let saved: Awaited<ReturnType<typeof appendEvent>>
    try {
      saved = await appendEvent('puzzle.solved', {
        puzzleId: run.puzzle.id,
        puzzleRating: run.puzzle.rating,
        misses: Math.min(run.misses, 999),
        hintUsed: run.hintUsed,
      })
    } catch {
      if (alive.current) {
        setView((current) => (current.kind === 'play' ? { ...current, said: { kind: 'saveFailed' } } : current))
      }
      return
    }
    const delta = saved.snapshot.puzzles.last?.delta ?? 0
    // Resolvido com erro ou dica: a posição volta na revisão (CLB-09). Sem gravar, só a revisão fica sem ela.
    const answer = run.puzzle.solution[0]
    if (outcome !== 'clean' && answer) {
      await appendEvent('mistake.made', {
        source: 'puzzle',
        refId: run.puzzle.id,
        step: 0,
        fen: run.puzzle.fen,
        expected: [answer],
      }).catch(() => undefined)
    }
    let stored: Recent[] | null = null
    try {
      await clearHelp(run.puzzle.id)
      await dropFromBatch(run.puzzle.id)
      stored = await addRecent(run.puzzle, {
        outcome,
        delta,
        rating: saved.snapshot.puzzles.rating,
        localDate: saved.snapshot.today,
      })
    } catch {
      // O resultado já está gravado. O lote e a lista de recentes são apoio: sem eles a tela segue.
    }
    if (!alive.current) return
    if (stored) setRecents(stored)
    setView((current) =>
      current.kind === 'play' && current.run.puzzle.id === run.puzzle.id
        ? { ...current, said: { kind: 'solved', outcome, mate: isCheckmate(run.pos), delta } }
        : current,
    )
  }

  const reply = (waiting: PuzzleRun) => {
    const { run, move } = playPuzzleReply(waiting)
    setView((current) =>
      current.kind === 'play' && current.run === waiting
        ? { ...current, run, announcement: move ? describeMove(move) : current.announcement }
        : current,
    )
    if (run.phase === 'solved') {
      play('vitoria')
      void finish(run)
    }
  }

  const onAttempt = (uci: string) => {
    if (view.kind !== 'play') return
    const result = playPuzzleMove(view.run, uci)
    if (result.verdict === 'ignored') return
    if (result.verdict === 'wrong') {
      setView({ ...view, run: result.run, said: { kind: 'wrong' } })
      void saveHelp(result.run.puzzle.id, result.run).catch(() => {})
      return
    }
    setView({ kind: 'play', run: result.run, hint: null, said: null, announcement: describeMove(result.move) })
    if (result.run.phase === 'solved') {
      play('vitoria')
      void finish(result.run)
    } else timer.current = setTimeout(() => reply(result.run), OPPONENT_REPLY_MS)
  }

  const onHint = () => {
    if (view.kind !== 'play') return
    const { run, square } = takePuzzleHint(view.run)
    const piece = square ? pieceAt(run.pos, square) : null
    if (!square || !piece) return
    void saveHelp(run.puzzle.id, run).catch(() => {})
    setView({
      ...view,
      run,
      hint: square,
      said: { kind: 'hint', square, piece: t(`core.pieceOf.${piece.type}`) },
    })
  }

  const onNext = async () => {
    if (view.kind !== 'play') return
    stopTimer()
    // Resolvido, o quebra-cabeça já saiu do lote; pulado, vai para o fim da fila.
    if (view.run.phase !== 'solved') await sendToBack(view.run.puzzle.id).catch(() => {})
    await load()
  }

  if (view.kind === 'loading') return <LoadState state="loading" />
  if (view.kind === 'error') return <LoadState state="error" onRetry={() => void load()} />
  if (view.kind === 'offline') {
    return <PuzzleEmpty text={t('quebra-cabecas.pip.offline')} onRetry={() => void load()} />
  }
  if (view.kind === 'none') return <PuzzleEmpty text={t('quebra-cabecas.pip.none')} onRetry={() => void load()} />

  return (
    <PuzzleBoard
      view={view}
      snapshot={snapshot}
      recents={recents}
      onAttempt={onAttempt}
      onHint={onHint}
      onNext={() => void onNext()}
      onRetrySave={() => void finish(view.run)}
    />
  )
}

/** A tela de quebra-cabeças (`/app/quebra-cabecas`). */
export function QuebraCabecas() {
  const status = useStoreStatus()
  if (!status.ready) return <LoadState state="loading" />
  // Outro dono (entrar ou sair da conta) é outro banco local: lote, recentes e rating são dele.
  return <PuzzleSession key={status.owner} />
}
