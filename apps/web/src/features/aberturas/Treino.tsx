import './aberturas.css'
import {
  CPU_REPLY_MS,
  describeMove,
  lastPlayedBy,
  type Opening,
  type OpeningMove,
  type OpeningVariation,
  type Position,
  parseTypedMove,
  pickVariation,
  sanPtBr,
  startTraining,
  type TrainingState,
  trainingBoard,
  trainingReduce,
} from '@pawnly/core'
import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { t, tn } from '../../lib/i18n'
import { play } from '../../lib/sound'
import { appendEvent, cryptoRng, useOpening, useOpenings, useSnapshot, useStoreStatus } from '../../lib/store'
import {
  Board,
  Button,
  Card,
  cx,
  Feedback,
  Icon,
  IconSquare,
  ListRow,
  LoadState,
  type MoveAttempt,
  MoveInput,
  PageHeader,
  Pill,
  PipEmpty,
  PipSay,
} from '../../ui'
import { countText } from './Aberturas'
import { Aula } from './Aula'
import { OPENINGS_PATH } from './paths'

/** O lance com o número dele na linha: "3. Bc4" ou "3... Cf6". */
function numbered(index: number, san: string): string {
  return t(index % 2 === 0 ? 'aberturas.treino.move.white' : 'aberturas.treino.move.black', {
    number: Math.floor(index / 2) + 1,
    san: sanPtBr(san),
  })
}

/** A linha jogada: "1. e4 e5 2. Cf3", com o último lance em destaque durante o treino. */
function MoveLine({ nodes, testId, mark }: { nodes: readonly OpeningMove[]; testId: string; mark: boolean }) {
  const moves = nodes.map((node, index) => ({ node, ply: index }))
  return (
    <div className="mv" data-testid={testId}>
      <span className="sr">{t('aberturas.treino.line')}</span>
      <Icon name="list" />
      {moves.map(({ node, ply }) => (
        <Fragment key={ply}>
          {' '}
          {ply % 2 === 0 ? <b>{ply / 2 + 1}.</b> : null}
          {ply % 2 === 0 ? ' ' : null}
          <span className={mark && ply === moves.length - 1 ? 'cur' : undefined}>{sanPtBr(node.san)}</span>
        </Fragment>
      ))}
    </div>
  )
}

interface RunProps {
  opening: Opening
  variation: OpeningVariation
  /** A pessoa escolheu a variação (OPN-10); senão foi a CPU que sorteou. */
  chosen: boolean
  /** Começa outro treino desta abertura, com a variação dada. */
  onStart: (variation: OpeningVariation, chosen: boolean) => void
  /** Abre a aula da variação (a escolhida no repertório é vista antes de ser treinada). */
  onLesson: (variation: OpeningVariation) => void
}

/** Um treino em andamento: o tabuleiro, a variação, a linha jogada e a explicação de cada lance. */
function TrainingRun({ opening, variation, chosen, onStart, onLesson }: RunProps) {
  const [state, setState] = useState<TrainingState | null>(() => startTraining(opening.color, variation))
  const [typed, setTyped] = useState<'unreadable' | 'illegal' | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [saved, setSaved] = useState<'no' | 'yes' | 'failed'>('no')
  const snapshot = useSnapshot()
  const recording = useRef(false)
  const repertoire = useRef<HTMLDivElement>(null)
  const summary = useRef<HTMLElement>(null)
  const repertoireId = useId()
  const summaryId = useId()

  const status = state?.status
  const completed = status === 'done' && state?.outcome === 'completed'

  // A CPU responde com o lance da variação pouco depois do lance da pessoa (OPN-06). Entre duas
  // vezes da CPU há sempre uma vez da pessoa, então cada resposta é uma nova passagem por `cpu_turn`.
  useEffect(() => {
    if (status !== 'cpu_turn') return
    const timer = setTimeout(() => {
      setState((current) => (current ? trainingReduce(current, { type: 'cpu' }) : current))
    }, CPU_REPLY_MS)
    return () => clearTimeout(timer)
  }, [status])

  /** Grava a linha concluída; só depois a tela conta a variação como vista e o dia como ativo (N2, OPN-08). */
  const record = useCallback(async () => {
    try {
      await appendEvent('opening.line_completed', { openingId: opening.id, variationId: variation.id })
      setSaved('yes')
    } catch {
      setSaved('failed')
    }
  }, [opening.id, variation.id])

  useEffect(() => {
    if (!completed || recording.current) return
    recording.current = true
    play('vitoria')
    void record()
  }, [completed, record])

  // O treino nasce de um toque: o início soa uma vez.
  const announced = useRef(false)
  useEffect(() => {
    if (announced.current) return
    announced.current = true
    play('inicio')
  }, [])

  useEffect(() => {
    if (status === 'done') summary.current?.scrollIntoView?.({ block: 'nearest' })
  }, [status])

  useEffect(() => {
    if (choosing) repertoire.current?.querySelector<HTMLElement>('button')?.focus()
  }, [choosing])

  if (!state) return <LoadState state="error" />

  const board = trainingBoard(state)
  const playing = state.status === 'your_turn'
  const done = state.status === 'done'
  const played = variation.line.slice(0, state.ply)
  const mine = lastPlayedBy(state, 'you')
  const theirs = lastPlayedBy(state, 'cpu')
  const item = Object.hasOwn(snapshot.openings.items, opening.id) ? snapshot.openings.items[opening.id] : undefined
  const seenIds = item?.seen ?? []
  const count = { seen: seenIds.length, total: item?.total ?? opening.variations.length }

  const attempt = (uci: string) => {
    setTyped(null)
    setState((current) => (current ? trainingReduce(current, { type: 'move', uci }) : current))
  }

  const onTyped = (text: string): boolean => {
    if (!playing) return false
    const read = parseTypedMove(text, state.positions[state.ply] as Position)
    if (!read.ok) {
      if (read.reason === 'illegal') play('ilegal')
      setTyped(read.reason)
      return false
    }
    attempt(read.move.uci)
    return true
  }

  const turn = done
    ? t(completed ? 'aberturas.treino.turn.completed' : 'aberturas.treino.turn.left')
    : state.status === 'off_book'
      ? t('aberturas.treino.turn.offBook')
      : t(playing ? 'aberturas.treino.turn.you' : 'aberturas.treino.turn.cpu')

  return (
    <div className="split opening">
      <Board
        fen={board.fen}
        orientation={opening.color}
        movable={playing}
        dests={board.dests}
        quiet={completed}
        lastMove={board.lastMove?.uci ?? null}
        label={t('aberturas.treino.board', { name: opening.name, variation: variation.name })}
        announcement={board.lastMove ? describeMove(board.lastMove) : ''}
        onMoveAttempt={(move: MoveAttempt) => attempt(`${move.from}${move.to}${move.promotion ?? ''}`)}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={opening.name}
          subtitle={t(`aberturas.color.${opening.color}`)}
          lead={<IconSquare icon="book" variant="ink" />}
          trailing={
            <Pill icon="shuffle">
              <span data-testid="opening-seen">{countText(count)}</span>
            </Pill>
          }
        />
        {completed && saved === 'yes' ? (
          <PipSay className="pre" mood="feliz" tone="ok">
            {t('aberturas.treino.pip.done')}
          </PipSay>
        ) : done && !completed ? (
          <PipSay className="pre" mood="pensando">
            {t('aberturas.treino.pip.left')}
          </PipSay>
        ) : (
          <PipSay className="pre" mood="pensando">
            {t(chosen ? 'aberturas.treino.pip.chosen' : 'aberturas.treino.pip.picked', {
              name: variation.name,
              tip: variation.tip,
            })}
          </PipSay>
        )}
        <div className="sh opn-status">
          <span>
            <Icon name="flag" />
            <span data-testid="opening-variation">{t('aberturas.treino.variation', { name: variation.name })}</span>
          </span>
          <span className="mut" data-testid="opening-turn">
            {turn}
          </span>
        </div>
        {played.length > 0 && !done ? <MoveLine nodes={played} testId="opening-line" mark /> : null}

        {state.offBook ? (
          <Card className="opn-card opn-off" role="status" data-testid="opening-off-book">
            <b>{t('aberturas.treino.offBook.title')}</b>{' '}
            <span className="mut">
              {t('aberturas.treino.offBook.book', { move: numbered(state.ply, state.offBook.book.san) })}
            </span>{' '}
            <span className="mut" data-testid="opening-book-why">
              {state.offBook.book.why}
            </span>
            <div className="btns">
              <Button variant="ghost" icon="undo" onClick={() => setState(trainingReduce(state, { type: 'undo' }))}>
                {t('aberturas.treino.offBook.undo')}
              </Button>
              <Button variant="ghost" icon="arrow" onClick={() => setState(trainingReduce(state, { type: 'leave' }))}>
                {t('aberturas.treino.offBook.leave')}
              </Button>
            </div>
          </Card>
        ) : mine ? (
          <Card className="opn-card" role="status" data-testid="opening-you">
            <b>{t('aberturas.treino.you.title', { move: sanPtBr(mine.node.san) })}</b>{' '}
            <span className="mut" data-testid="opening-you-why">
              {mine.node.why}
            </span>
          </Card>
        ) : done ? null : (
          <Card className="opn-card" data-testid="opening-you">
            <b>{t('aberturas.treino.you.prompt')}</b>{' '}
            <span className="mut">{t('aberturas.treino.you.promptDetail')}</span>
          </Card>
        )}

        {theirs || !done ? (
          <Card night className="opn-card opn-cpu" role="status" data-testid="opening-cpu">
            <div className="row">
              <Pill volt icon="cpu">
                {t('aberturas.treino.cpu.tag')}
              </Pill>
              <b>
                {theirs
                  ? t('aberturas.treino.cpu.title', { move: sanPtBr(theirs.node.san), variation: variation.name })
                  : t(state.status === 'cpu_turn' ? 'aberturas.treino.cpu.first' : 'aberturas.treino.cpu.waiting')}
              </b>
            </div>
            {theirs ? <p data-testid="opening-cpu-why">{theirs.node.why}</p> : null}
          </Card>
        ) : null}

        {done ? (
          <section className="card opn-card opn-summary" aria-labelledby={summaryId} ref={summary}>
            <div className="row sp">
              <h2 id={summaryId}>{t('aberturas.treino.summary.title')}</h2>
              {completed && saved === 'yes' ? (
                <Pill volt icon="flame">
                  <span data-testid="opening-streak">{tn('aberturas.treino.streak', snapshot.streak.current)}</span>
                </Pill>
              ) : null}
            </div>
            <p className="mut" data-testid="opening-result">
              {t(completed && saved === 'yes' ? 'aberturas.treino.summary.seen' : 'aberturas.treino.summary.notSeen')}
            </p>
            <h3>{t('aberturas.treino.summary.moves')}</h3>
            <MoveLine nodes={played} testId="opening-summary-moves" mark={false} />
            <h3>{t('aberturas.treino.summary.ideas')}</h3>
            <ul className="okl" data-testid="opening-ideas">
              {variation.keyIdeas.map((idea) => (
                <li key={idea}>
                  <span className="ck">
                    <Icon name="check" />
                  </span>
                  <span>{idea}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {saved === 'failed' ? (
          <Feedback tone="no" icon="shield" role="alert">
            {t('aberturas.treino.saveFailed')}{' '}
            <Button variant="ghost" fit icon="sync" onClick={() => void record()}>
              {t('aberturas.treino.saveRetry')}
            </Button>
          </Feedback>
        ) : null}

        {done ? null : <MoveInput onSubmit={onTyped} disabled={!playing} />}
        {typed ? (
          <Feedback tone="info" icon="keyboard" role="status">
            {t(`aberturas.treino.typed.${typed}`)}
          </Feedback>
        ) : null}

        <section
          className={cx('opn-rep', choosing && 'open')}
          id={repertoireId}
          aria-label={t('aberturas.treino.repertoire')}
        >
          <div className="sh">
            <span>
              <Icon name="book" />
              {t('aberturas.treino.repertoire')}
            </span>
            <span className="mut">{t('aberturas.treino.repertoireNote')}</span>
          </div>
          <div className="les2 one" ref={repertoire}>
            {opening.variations.map((other, index) => (
              <ListRow
                key={other.id}
                number={index + 1}
                title={other.name}
                subtitle={t(
                  other.id === variation.id
                    ? 'aberturas.treino.state.current'
                    : seenIds.includes(other.id)
                      ? 'aberturas.treino.state.seen'
                      : 'aberturas.treino.state.new',
                )}
                state={other.id === variation.id ? 'current' : 'default'}
                trailing={null}
                onClick={() => onLesson(other)}
              />
            ))}
          </div>
        </section>

        <div className="btns">
          <Button
            icon="shuffle"
            onClick={() => {
              // OPN-02: a CPU sorteia outra variação, diferente da que está em treino.
              const next = pickVariation(opening.variations, variation.id, cryptoRng)
              if (next) onStart(next, false)
            }}
          >
            {t('aberturas.treino.other')}
          </Button>
          {done ? (
            <Button variant="ghost" icon="undo" onClick={() => onStart(variation, true)}>
              {t('aberturas.treino.repeat')}
            </Button>
          ) : null}
          <Button variant="ghost" icon="list" aria-controls={repertoireId} onClick={() => setChoosing(true)}>
            {t('aberturas.treino.choose')}
          </Button>
        </div>
      </div>
    </div>
  )
}

interface Session {
  variation: OpeningVariation
  chosen: boolean
  /** A aula vem antes do treino (abrir a abertura ou escolher a variação). */
  lesson: boolean
  /** Cada aula ou treino começado é uma tela nova: nada do anterior sobra. */
  run: number
}

/** Decide o que a rota do treino mostra: carregando, erro, abertura que não existe ou o treino da variação sorteada. */
function TrainingGate({ id }: { id: string }) {
  const opening = useOpening(id)
  const openings = useOpenings()
  const status = useStoreStatus()
  const snapshot = useSnapshot()
  const [session, setSession] = useState<Session | null>(null)
  const started = useRef(false)

  const [search] = useSearchParams()
  const asked = search.get('variacao')

  /** A aula não grava nada: o treino só conta quando começa. */
  const teach = useCallback((variation: OpeningVariation, chosen: boolean) => {
    setSession((current) => ({ variation, chosen, lesson: true, run: (current?.run ?? 0) + 1 }))
  }, [])

  const begin = useCallback(
    (variation: OpeningVariation, chosen: boolean) => {
      setSession((current) => ({ variation, chosen, lesson: false, run: (current?.run ?? 0) + 1 }))
      // A variação deste treino fica gravada para a CPU não repeti-la no próximo (OPN-02).
      void appendEvent('opening.training_started', { openingId: id, variationId: variation.id, chosen }).catch(
        () => undefined,
      )
    },
    [id],
  )

  // O sorteio espera a lista de aberturas e o progresso do aparelho: é deles que vem a variação do treino anterior.
  const ready = opening.state === 'ready' && openings.state === 'ready' && status.ready
  const last = Object.hasOwn(snapshot.openings.items, id) ? (snapshot.openings.items[id]?.last ?? null) : null
  useEffect(() => {
    if (!ready || started.current || !opening.data) return
    // `?variacao=` (o nome tocado na partida) abre a aula dela; sem ele, a CPU sorteia.
    const wanted = opening.data.variations.find((variation) => variation.id === asked)
    const picked = wanted ?? pickVariation(opening.data.variations, last, cryptoRng)
    if (!picked) return
    started.current = true
    teach(picked, wanted !== undefined)
  }, [ready, opening.data, last, asked, teach])

  if (opening.state === 'error' && opening.error?.code === 'not_found') {
    return (
      <PipEmpty
        mood="pensando"
        text={t('aberturas.treino.pip.missing')}
        action={{ label: t('aberturas.back'), to: OPENINGS_PATH, icon: 'book' }}
      />
    )
  }
  if (opening.state === 'error' || openings.state === 'error') {
    return (
      <LoadState
        state="error"
        onRetry={() => {
          opening.retry()
          openings.retry()
        }}
      />
    )
  }
  if (!opening.data || session === null) return <LoadState state="loading" />

  if (session.lesson) {
    return (
      <Aula
        key={session.run}
        opening={opening.data}
        variation={session.variation}
        onTrain={() => begin(session.variation, session.chosen)}
        onLesson={(variation) => teach(variation, true)}
      />
    )
  }
  return (
    <TrainingRun
      key={session.run}
      opening={opening.data}
      variation={session.variation}
      chosen={session.chosen}
      onStart={begin}
      onLesson={(variation) => teach(variation, true)}
    />
  )
}

/** A tela de treino de uma abertura (`/app/aberturas/:id`). */
export function Treino() {
  const { id = '' } = useParams()
  // Outra abertura é outra tela: nada do treino anterior sobra.
  return <TrainingGate key={id} id={id} />
}
