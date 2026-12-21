import {
  describeMove,
  LEVELS,
  legalDests,
  type Move,
  type Position,
  parseTypedMove,
  parseUci,
  positionFromFen,
  replay,
  sanPtBr,
  startPosition,
  tryUci,
} from '@pawnly/core'
import { type CSSProperties, Fragment, useState } from 'react'
import { t, tn } from '../../lib/i18n'
import {
  Board,
  Button,
  Card,
  Feedback,
  Icon,
  IconButton,
  IconSquare,
  ListRow,
  Mark,
  type MoveAttempt,
  MoveInput,
  OfflineNotice,
  Pill,
  type PipMood,
  PipSay,
  ProgressBar,
  Segmented,
  type SegmentedOption,
  Switch,
} from '../../ui'
import { PieceShape } from '../../ui/Board/pieces'
import { Head, Spark } from './mock'
import { Rich } from './Rich'

/**
 * As demonstrações vivas da apresentação. Cada uma usa o `Board` do kit e as regras do core:
 * toda posição sai de `positionFromFen` ou de `replay`, e todo lance passa por `tryUci`. Lance
 * ilegal nunca muda o tabuleiro. Os dados (posições, lances, textos) são de exemplo e não gravam
 * progresso: para isso existe o app.
 */

function open(fen: string): Position {
  const opened = positionFromFen(fen)
  if (!opened.ok) throw new Error(`apresentação: FEN inválido: ${fen}`)
  return opened.pos
}

function line(ucis: readonly string[]): { pos: Position; moves: Move[] } {
  const played = replay(startPosition(), ucis)
  if (!played.ok) throw new Error(`apresentação: lance ilegal na linha ${ucis.join(' ')}`)
  return { pos: played.pos, moves: played.moves }
}

function uciOf(attempt: MoveAttempt): string {
  return `${attempt.from}${attempt.to}${attempt.promotion ?? ''}`
}

function squares(uci: string): string[] {
  const parsed = parseUci(uci)
  return parsed ? [parsed.from, parsed.to] : []
}

const SMALL: CSSProperties = { fontSize: '.92em' }
const SAME_SIZE: CSSProperties = { fontSize: '1em' }
const NIGHT_TEXT: CSSProperties = { marginTop: '.5em', color: 'var(--on-night2)' }
const NIGHT_TEXT_SMALL: CSSProperties = { marginTop: '.4em', fontSize: '.92em', color: 'var(--on-night2)' }
const PUSH_RIGHT: CSSProperties = { marginLeft: 'auto' }
const TIGHT: CSSProperties = { gap: '.4em' }
const ABOVE: CSSProperties = { marginTop: '.6em' }

interface Turn {
  id: number
  white: string
  black: string | null
}

/** Os lances em pares, com a notação em PT-BR: `1. e4 e5`, `2. Cf3 Cc6`. */
function turnsOf(moves: readonly Move[]): Turn[] {
  const turns: Turn[] = []
  for (let index = 0; index < moves.length; index += 2) {
    const black = moves[index + 1]
    turns.push({
      id: index / 2 + 1,
      white: sanPtBr((moves[index] as Move).san),
      black: black ? sanPtBr(black.san) : null,
    })
  }
  return turns
}

/** A linha de lances em uma faixa (`.mv`); o último lance fica marcado. */
function MoveLine({ moves }: { moves: readonly Move[] }) {
  const turns = turnsOf(moves)
  return (
    <div className="mv">
      <Icon name="list" />
      {turns.map((turn) => {
        const last = turn.id === turns.length
        const both = `${turn.white} ${turn.black ?? ''}`
        return (
          <Fragment key={turn.id}>
            <b>{turn.id}.</b>
            {last && turn.black !== null ? turn.white : null}
            {last ? <span className="cur">{turn.black ?? turn.white}</span> : both}
          </Fragment>
        )
      })}
    </div>
  )
}

// ---------- lição: o cavalo de g1 para f3 ----------

/** O passo 2 da lição de exemplo. Com os dois reis: sem eles a posição não é de xadrez. */
const LESSON_POSITION = open('4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1')
const LESSON_MOVE = 'g1f3'
const LESSON_TARGET = 'f3'
const LESSON_STEPS = [1, 2, 3, 4, 5, 6] as const
const LESSON_START = 2

interface LessonState {
  /** A posição depois do lance certo; `null` enquanto o passo espera o lance. */
  fen: string | null
  feedback: 'ok' | 'no' | null
  target: string | null
  announcement: string
}

const LESSON_FRESH: LessonState = { fen: null, feedback: null, target: null, announcement: '' }

/** A lição de exemplo: lance certo avança o passo; qualquer outro deixa a peça onde estava e traz a dica. */
export function LessonDemo({ wide }: { wide?: boolean }) {
  const [state, setState] = useState(LESSON_FRESH)
  const solved = state.fen !== null
  const step = solved ? LESSON_START + 1 : LESSON_START

  const miss = () => setState((current) => ({ ...current, feedback: 'no' }))
  const attempt = (uci: string): boolean => {
    const played = uci === LESSON_MOVE ? tryUci(LESSON_POSITION, uci) : null
    if (!played?.ok) {
      miss()
      return false
    }
    setState({ fen: played.pos.fen, feedback: 'ok', target: null, announcement: describeMove(played.move) })
    return true
  }
  const typed = (text: string): boolean => {
    const parsed = parseTypedMove(text, LESSON_POSITION)
    if (parsed.ok) return attempt(parsed.move.uci)
    miss()
    return false
  }
  const reset = () => setState(LESSON_FRESH)

  const header = (
    <Head
      lead={<IconSquare icon="knight" variant="ink" />}
      title={t('landing.lesson.title')}
      sub={t('landing.lesson.step', { step, total: LESSON_STEPS.length })}
    >
      {wide ? (
        <Pill icon="cap">{t('landing.lesson.position')}</Pill>
      ) : (
        <IconButton icon="x" label={t('landing.lesson.close')} onClick={reset} />
      )}
    </Head>
  )
  const board = (
    <Board
      fen={state.fen ?? LESSON_POSITION.fen}
      movable={!solved}
      dests={legalDests(LESSON_POSITION)}
      lastMove={solved ? LESSON_MOVE : null}
      target={state.target}
      label={t('landing.lesson.board')}
      announcement={state.announcement}
      onMoveAttempt={(move) => attempt(uciOf(move))}
      onIllegalAttempt={miss}
    />
  )
  const rest = (
    <>
      <Card>
        <Rich text={t(wide ? 'landing.lesson.instructionWide' : 'landing.lesson.instruction')} />
      </Card>
      {state.feedback === 'ok' ? (
        <PipSay mood="feliz" tone="ok">
          {t('landing.lesson.pip.ok')}
        </PipSay>
      ) : null}
      {state.feedback === 'no' ? <PipSay mood="pensando">{t('landing.lesson.pip.no')}</PipSay> : null}
      <MoveInput onSubmit={typed} />
      <div className="btns">
        <Button
          variant="ghost"
          icon="bulb"
          disabled={solved}
          onClick={() => setState((current) => ({ ...current, feedback: 'no', target: LESSON_TARGET }))}
        >
          {t('landing.lesson.hint')}
        </Button>
        <Button variant="ghost" icon="undo" onClick={reset}>
          {t('landing.lesson.redo')}
        </Button>
      </div>
      <div className="sh">
        <span>
          <Icon name="list" />
          {t('landing.lesson.list')}
        </span>
        <span className="mut">{t('landing.lesson.minutes')}</span>
      </div>
      <div className="les2 one">
        {LESSON_STEPS.map((number) => (
          <ListRow
            key={number}
            number={number}
            state={number < step ? 'done' : number === step ? 'current' : 'default'}
            title={t(`landing.lesson.steps.${number}.title`)}
            subtitle={t(`landing.lesson.steps.${number}.text`)}
            trailing={null}
          />
        ))}
      </div>
    </>
  )
  const bar = <ProgressBar value={step} max={LESSON_STEPS.length} label={t('landing.lesson.progress')} />

  if (wide) {
    return (
      <div className="split">
        {board}
        <div className="panel">
          {header}
          {bar}
          {rest}
        </div>
      </div>
    )
  }
  return (
    <>
      {header}
      {bar}
      {board}
      {rest}
    </>
  )
}

// ---------- quebra-cabeça: Ta8, mate em 1 ----------

const PUZZLE_POSITION = open('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')
const PUZZLE_RATING = 640
const PUZZLE_GAIN = 12
const PUZZLE_HINT = 'a1'

interface PuzzleState {
  fen: string | null
  lastMove: string | null
  feedback: 'ok' | 'no' | null
  misses: number
  hint: boolean
  announcement: string
}

const PUZZLE_FRESH: PuzzleState = {
  fen: null,
  lastMove: null,
  feedback: null,
  misses: 0,
  hint: false,
  announcement: '',
}

/** O quebra-cabeça de exemplo: só o lance que dá xeque-mate resolve; os outros contam um erro. */
export function PuzzleDemo({ wide }: { wide?: boolean }) {
  const [state, setState] = useState(PUZZLE_FRESH)
  const solved = state.fen !== null

  const miss = () => setState((current) => ({ ...current, feedback: 'no', misses: current.misses + 1 }))
  const attempt = (uci: string) => {
    const played = tryUci(PUZZLE_POSITION, uci)
    if (!played.ok || !played.move.mate) {
      miss()
      return
    }
    setState((current) => ({
      ...current,
      fen: played.pos.fen,
      lastMove: uci,
      feedback: 'ok',
      hint: false,
      announcement: describeMove(played.move),
    }))
  }

  const header = (
    <Head
      lead={<IconSquare icon="puzzle" variant="ink" />}
      title={t('landing.puzzle.screen.title')}
      sub={t('landing.puzzle.screen.goal')}
    >
      <Pill icon="chart">
        {t('landing.puzzle.screen.rating')} <b>{solved ? PUZZLE_RATING + PUZZLE_GAIN : PUZZLE_RATING}</b>
        {solved ? <b className="gain"> {t('landing.puzzle.screen.gain')}</b> : null}
      </Pill>
    </Head>
  )
  const task = (
    <Feedback tone="info" icon="target">
      {t(wide ? 'landing.puzzle.screen.taskWide' : 'landing.puzzle.screen.task')}
    </Feedback>
  )
  const board = (
    <Board
      fen={state.fen ?? PUZZLE_POSITION.fen}
      movable={!solved}
      dests={legalDests(PUZZLE_POSITION)}
      lastMove={state.lastMove}
      highlights={state.hint ? [PUZZLE_HINT] : undefined}
      label={t('landing.puzzle.screen.board')}
      announcement={state.announcement}
      onMoveAttempt={(move) => attempt(uciOf(move))}
      onIllegalAttempt={miss}
    />
  )
  const rest = (
    <>
      {state.feedback === 'ok' ? (
        <PipSay mood="feliz" tone="ok">
          {t('landing.puzzle.screen.pip.ok')}
        </PipSay>
      ) : null}
      {state.feedback === 'no' ? <PipSay mood="errou">{t('landing.puzzle.screen.pip.no')}</PipSay> : null}
      <div className="row sp mut">
        <span className="row" style={TIGHT}>
          <Icon name="x" />
          <span>{t('landing.puzzle.screen.misses', { count: state.misses })}</span>
        </span>
        <span className="row" style={TIGHT}>
          <Icon name="scale" />
          {t('landing.puzzle.screen.source')}
        </span>
      </div>
      <div className="btns">
        <Button
          variant="ghost"
          icon="bulb"
          disabled={solved}
          onClick={() =>
            setState((current) => ({ ...current, hint: true, announcement: t('landing.puzzle.screen.hintSpoken') }))
          }
        >
          {t('landing.puzzle.screen.hint')}
        </Button>
        <Button arrow onClick={() => setState(PUZZLE_FRESH)}>
          {t('landing.puzzle.screen.next')}
        </Button>
      </div>
      {wide ? (
        <Card>
          <div className="row sp">
            <h5>
              <Icon name="chart" />
              {t('landing.puzzle.screen.chart')}
            </h5>
            <span className="mut">{t('landing.puzzle.screen.chartRange')}</span>
          </div>
          <Spark label={t('landing.puzzle.screen.chartLabel')} />
        </Card>
      ) : null}
      <div className="sh">
        <span>
          <Icon name="clock" />
          {t('landing.puzzle.screen.recent')}
        </span>
        <span className="mut">{t('landing.puzzle.screen.recentCount')}</span>
      </div>
      <div className="les2 one">
        <ListRow
          icon="target"
          state="done"
          title={t('landing.puzzle.screen.items.mate.title')}
          subtitle={t('landing.puzzle.screen.items.mate.text')}
        />
        <ListRow
          icon="knight"
          trailing="undo"
          title={t('landing.puzzle.screen.items.fork.title')}
          subtitle={t('landing.puzzle.screen.items.fork.text')}
        />
        {wide ? (
          <ListRow
            icon="bolt"
            state="done"
            title={t('landing.puzzle.screen.items.pin.title')}
            subtitle={t('landing.puzzle.screen.items.pin.text')}
          />
        ) : null}
      </div>
    </>
  )

  if (wide) {
    return (
      <div className="split">
        {board}
        <div className="panel">
          {header}
          {task}
          {rest}
        </div>
      </div>
    )
  }
  return (
    <>
      {header}
      {task}
      {board}
      {rest}
    </>
  )
}

// ---------- abertura: a Italiana e as três respostas das Pretas ----------

const OPENING_BASE = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'] as const
const VARIATIONS = (
  [
    { id: 'giuoco', uci: 'f8c5' },
    { id: 'dois-cavalos', uci: 'g8f6' },
    { id: 'hungara', uci: 'f8e7' },
  ] as const
).map((variation, index) => ({ ...variation, number: index + 1, ...line([...OPENING_BASE, variation.uci]) }))

type Variation = (typeof VARIATIONS)[number]

interface OpeningState {
  current: number
  seen: readonly number[]
  offBook: boolean
  /** A variação acabou de ser trocada: a peça desliza e a troca é anunciada. */
  moved: boolean
}

function variationName(variation: Variation): string {
  return t(`landing.opening.variations.${variation.id}.name`)
}

/** Sorteia uma variação diferente da atual (a CPU não repete a anterior). */
function pickOther(current: number): number {
  const others = VARIATIONS.map((variation) => variation.number - 1).filter((index) => index !== current)
  return others[Math.floor(Math.random() * others.length)] ?? current
}

export interface OpeningDemoProps {
  wide?: boolean
  /** As variações já vistas ao abrir (índices). Padrão: só a primeira. */
  seen?: readonly number[]
  /** Seta de exemplo no tabuleiro (a janela do topo aponta o ataque a f7). */
  arrow?: string
}

/** O treino de abertura de exemplo: a CPU troca de variação e explica a resposta dela. */
export function OpeningDemo({ wide, seen = [0], arrow }: OpeningDemoProps) {
  const [state, setState] = useState<OpeningState>({ current: 0, seen, offBook: false, moved: false })
  const variation = VARIATIONS[state.current] as Variation
  const name = variationName(variation)
  const san = sanPtBr((variation.moves.at(-1) as Move).san)

  const other = () =>
    setState((current) => {
      const next = pickOther(current.current)
      return {
        current: next,
        seen: current.seen.includes(next) ? current.seen : [...current.seen, next],
        offBook: false,
        moved: true,
      }
    })
  const setOffBook = (offBook: boolean) => setState((current) => ({ ...current, offBook }))

  const header = (
    <Head
      lead={<IconSquare icon="book" variant="ink" />}
      title={t('landing.opening.screen.title')}
      sub={t('landing.opening.screen.side')}
    >
      <Pill icon="shuffle">
        {t('landing.opening.screen.seen', { seen: state.seen.length, total: VARIATIONS.length })}
      </Pill>
    </Head>
  )
  const pip = (
    <PipSay mood="pensando">
      {t('landing.opening.screen.pip.drawn', { name, tip: t(`landing.opening.variations.${variation.id}.tip`) })}
    </PipSay>
  )
  const board = (
    <Board
      className={wide ? undefined : 'bw8'}
      fen={variation.pos.fen}
      lastMove={state.moved ? variation.uci : null}
      highlights={squares(variation.uci)}
      arrow={arrow}
      label={t('landing.opening.screen.board')}
      announcement={
        state.offBook
          ? t('landing.opening.screen.offBookSpoken')
          : state.moved
            ? t('landing.opening.screen.chosen', { name })
            : ''
      }
    />
  )
  const moves = <MoveLine moves={variation.moves} />
  const explain = (
    <>
      {state.offBook ? null : (
        <Card style={wide ? undefined : SMALL}>
          <b>{t('landing.opening.screen.you.title')}</b>{' '}
          <span className="mut" style={SAME_SIZE}>
            {t('landing.opening.screen.you.text')}
          </span>
        </Card>
      )}
      <Card night>
        <div className="row">
          <Pill volt icon="cpu">
            {t('landing.opening.screen.cpu')}
          </Pill>
          <b>{t('landing.opening.screen.cpuPlayed', { san, name })}</b>
        </div>
        <p style={wide ? NIGHT_TEXT : NIGHT_TEXT_SMALL}>{t(`landing.opening.variations.${variation.id}.why`)}</p>
      </Card>
      {state.offBook ? (
        <Card role="status" style={wide ? undefined : SMALL}>
          <b>{t('landing.opening.screen.offBook.title')}</b>{' '}
          <span className="mut" style={SAME_SIZE}>
            {t('landing.opening.screen.offBook.text')}
          </span>
          <div className="btns" style={ABOVE}>
            <Button variant="ghost" icon="undo" onClick={() => setOffBook(false)}>
              {t('landing.opening.screen.undo')}
            </Button>
            <Button variant="ghost" icon="arrow" onClick={() => setOffBook(false)}>
              {t('landing.opening.screen.goOn')}
            </Button>
          </div>
        </Card>
      ) : null}
    </>
  )
  const list = wide ? (
    <>
      <div className="sh">
        <span>
          <Icon name="book" />
          {t('landing.opening.screen.list')}
        </span>
        <span className="mut">{t('landing.opening.screen.listHint')}</span>
      </div>
      <div className="les2 one">
        {VARIATIONS.map((item) => {
          const index = item.number - 1
          const status = index === state.current ? 'current' : state.seen.includes(index) ? 'seen' : 'new'
          return (
            <ListRow
              key={item.id}
              number={item.number}
              state={status === 'current' ? 'current' : 'default'}
              title={variationName(item)}
              subtitle={t(`landing.opening.screen.state.${status}`)}
              trailing={null}
            />
          )
        })}
      </div>
    </>
  ) : null
  const actions = (
    <div className="btns">
      <Button icon="shuffle" onClick={other}>
        {t('landing.opening.screen.other')}
      </Button>
      <Button variant="ghost" icon="exit" onClick={() => setOffBook(true)}>
        {t('landing.opening.screen.leave')}
      </Button>
    </div>
  )

  if (wide) {
    return (
      <div className="split">
        {board}
        <div className="panel">
          {header}
          {pip}
          {moves}
          {explain}
          {list}
          {actions}
        </div>
      </div>
    )
  }
  return (
    <>
      {header}
      {pip}
      {board}
      {moves}
      {explain}
      {actions}
    </>
  )
}

// ---------- partida: uma Espanhola até o quinto lance ----------

const GAME_MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7'] as const
/** O lance que a dica aponta na posição completa: Te1 protege o peão de e4. */
const GAME_HINT = 'f1e1'
const GAME_LEVEL = 3

interface GameState {
  /** Quantos meios-lances da linha estão no tabuleiro. */
  plies: number
  level: number
  hint: boolean
  confirm: boolean
  message: 'start' | 'hint' | 'undone' | 'resigned'
}

const GAME_FRESH: GameState = {
  plies: GAME_MOVES.length,
  level: GAME_LEVEL,
  hint: false,
  confirm: false,
  message: 'start',
}

/** A partida de exemplo: nível, dica com seta, voltar o último par de lances e desistir com confirmação. */
export function GameDemo({ wide }: { wide?: boolean }) {
  const [state, setState] = useState(GAME_FRESH)
  const { pos, moves } = line(GAME_MOVES.slice(0, state.plies))
  const levelName = t(`core.level.${state.level}`)

  // A dica é o próximo lance da linha; na posição completa, Te1. Só vale se for legal aqui.
  const hintUci = state.plies === GAME_MOVES.length ? GAME_HINT : (GAME_MOVES[state.plies] as string)
  const hintMove = tryUci(pos, hintUci)
  const hintText = !hintMove.ok
    ? ''
    : state.plies === GAME_MOVES.length
      ? t('landing.play.screen.hintFirst')
      : t('landing.play.screen.hintMove', { move: describeMove(hintMove.move) })

  const message =
    state.message === 'hint'
      ? hintText
      : state.message === 'start'
        ? t('landing.play.screen.start', { level: state.level })
        : t(`landing.play.screen.${state.message}`)

  const header = (
    <Head
      lead={<IconSquare icon="knight" variant="ink" />}
      title={t('landing.play.screen.title')}
      sub={t('landing.play.screen.level', { level: state.level, name: levelName })}
    >
      <Pill volt>{t('landing.play.screen.turn')}</Pill>
    </Head>
  )
  const levels = (
    <fieldset className="lvl" aria-label={t('landing.play.screen.levels')}>
      {LEVELS.map(({ level }) => (
        <button
          key={level}
          type="button"
          aria-pressed={level === state.level}
          aria-label={t('landing.play.screen.levelButton', { level, name: t(`core.level.${level}`) })}
          onClick={() => setState((current) => ({ ...current, level, message: 'start' }))}
        >
          {level}
        </button>
      ))}
    </fieldset>
  )
  const board = (
    <Board
      className={wide ? undefined : 'bw8'}
      fen={pos.fen}
      arrow={state.hint && hintMove.ok ? hintUci : null}
      label={t('landing.play.screen.board')}
    />
  )
  const status = (
    <>
      <Feedback tone="info" icon="cpu" role="status">
        {message}
      </Feedback>
      {state.confirm ? (
        <div className="fb no">
          <Icon name="flag" />
          {t('landing.play.screen.confirm')}
          <span className="btns" style={PUSH_RIGHT}>
            <Button variant="ghost" onClick={() => setState((current) => ({ ...current, confirm: false }))}>
              {t('landing.play.screen.no')}
            </Button>
            <Button onClick={() => setState((current) => ({ ...current, confirm: false, message: 'resigned' }))}>
              {t('landing.play.screen.yes')}
            </Button>
          </span>
        </div>
      ) : null}
      <div className="btns">
        <Button
          variant="ghost"
          icon="bulb"
          onClick={() => setState((current) => ({ ...current, hint: true, message: 'hint' }))}
        >
          {t('landing.play.screen.hint')}
        </Button>
        <Button
          variant="ghost"
          icon="undo"
          onClick={() =>
            setState((current) => ({
              ...current,
              plies: current.plies > 2 ? current.plies - 2 : current.plies,
              hint: false,
              message: 'undone',
            }))
          }
        >
          {t('landing.play.screen.undo')}
        </Button>
        <Button variant="ghost" icon="flag" onClick={() => setState((current) => ({ ...current, confirm: true }))}>
          {t('landing.play.screen.resign')}
        </Button>
      </div>
    </>
  )

  if (wide) {
    const turns = turnsOf(moves)
    return (
      <div className="split">
        {board}
        <div className="panel">
          {header}
          {levels}
          <Card>
            <div className="row sp">
              <div className="row">
                <span className="av2 b">
                  <svg className="pcb" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                    <PieceShape type="k" color="b" />
                  </svg>
                </span>
                <span>
                  <b>{t('landing.play.screen.cpu')}</b>
                  <br />
                  <span className="mut">{t('landing.play.screen.cpuSide')}</span>
                </span>
              </div>
              <Pill icon="clock">{t('landing.play.screen.cpuClock')}</Pill>
            </div>
            <hr className="hr" />
            <div className="row sp">
              <div className="row">
                <span className="av2">
                  <svg className="pcw" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                    <PieceShape type="k" color="w" />
                  </svg>
                </span>
                <span>
                  <b>{t('landing.play.screen.you')}</b>
                  <br />
                  <span className="mut">{t('landing.play.screen.youSide')}</span>
                </span>
              </div>
              <Pill volt icon="clock">
                {t('landing.play.screen.youClock')}
              </Pill>
            </div>
          </Card>
          <Card>
            <div className="row sp">
              <h5>
                <Icon name="list" />
                {t('landing.play.screen.moves')}
              </h5>
              <span className="mut">{tn('landing.play.screen.moveCount', turns.length)}</span>
            </div>
            <div className="mt">
              {turns.map((turn) => {
                const last = turn.id === turns.length
                return [
                  <b key={`n${turn.id}`}>{turn.id}.</b>,
                  <span key={`w${turn.id}`} className={last && turn.black === null ? 'cur' : undefined}>
                    {turn.white}
                  </span>,
                  <span key={`b${turn.id}`} className={last && turn.black !== null ? 'cur' : undefined}>
                    {turn.black}
                  </span>,
                ]
              })}
            </div>
          </Card>
          {status}
        </div>
      </div>
    )
  }
  return (
    <>
      {header}
      {levels}
      {board}
      <MoveLine moves={moves} />
      {status}
    </>
  )
}

// ---------- instalar: passos por plataforma e o modo offline ----------

type Platform = 'android' | 'ios' | 'desktop'

const PLATFORMS: readonly { value: Platform; icon: 'phone' | 'monitor' }[] = [
  { value: 'android', icon: 'phone' },
  { value: 'ios', icon: 'phone' },
  { value: 'desktop', icon: 'monitor' },
]
const INSTALL_STEPS = [1, 2, 3] as const
const BIG_MARK: CSSProperties = { width: '4.4em', height: '4.4em' }
const STEP_LIST: CSSProperties = { display: 'grid', gap: '.6em' }
const SLIM_CARD: CSSProperties = { padding: '.7em 1em' }

/** Os três passos de instalação de uma plataforma. */
export function InstallSteps({ platform }: { platform: Platform }) {
  return (
    <>
      {INSTALL_STEPS.map((step) => (
        <div key={step} className="stp">
          <i>{step}</i>
          <span>
            <Rich text={t(`landing.install.screen.steps.${platform}.${step}`)} />
          </span>
        </div>
      ))}
    </>
  )
}

/** A tela de instalar de exemplo: o passo a passo de cada plataforma e a chave que simula ficar sem rede. */
export function InstallDemo({ installTo }: { installTo: string }) {
  const [platform, setPlatform] = useState<Platform>('android')
  const [offline, setOffline] = useState(false)
  const mood: PipMood = offline ? 'pensando' : 'feliz'
  const options: SegmentedOption<Platform>[] = PLATFORMS.map(({ value, icon }) => ({
    value,
    icon,
    label: t(`landing.install.points.${value}`),
  }))

  return (
    <>
      <OfflineNotice online={!offline} />
      <PipSay mood={mood}>
        {t(offline ? 'landing.install.screen.pip.offline' : 'landing.install.screen.pip.online')}
      </PipSay>
      <div className="ihd">
        <span className="amk" style={BIG_MARK}>
          <Mark />
        </span>
        <h4>{t('landing.install.screen.title')}</h4>
        <div className="mut">{t('landing.install.screen.text')}</div>
      </div>
      <Segmented
        options={options}
        value={platform}
        onChange={setPlatform}
        label={t('landing.install.screen.platform')}
      />
      <div style={STEP_LIST}>
        <InstallSteps platform={platform} />
      </div>
      <Button icon="download" to={installTo}>
        {t('landing.install.screen.install')}
      </Button>
      <Card>
        <h5>
          <Icon name="wifioff" />
          {t('landing.install.screen.offlineTitle')}
        </h5>
        <ul className="okl">
          {(['lessons', 'puzzles', 'game'] as const).map((item) => (
            <li key={item}>
              <span className="ck">
                <Icon name="check" />
              </span>
              {t(`landing.install.screen.${item}`)}
            </li>
          ))}
        </ul>
      </Card>
      <Card style={SLIM_CARD}>
        <Switch
          checked={offline}
          onChange={setOffline}
          label={t('landing.install.screen.simulate')}
          hint={offline ? t('landing.install.screen.simulateHint') : undefined}
        />
      </Card>
    </>
  )
}
