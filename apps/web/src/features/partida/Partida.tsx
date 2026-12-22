import './partida.css'
import {
  type Color,
  canTakeback,
  describeMove,
  type Game,
  type GameDoc,
  humanToMove,
  LEVELS,
  legalDests,
  levelInfo,
  type Move,
  sanPtBr,
  turnOf,
} from '@pawnly/core'
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { t, tn } from '../../lib/i18n'
import { useSnapshot, useStoreStatus } from '../../lib/store'
import {
  Board,
  Button,
  Card,
  cx,
  Feedback,
  Icon,
  IconSquare,
  LoadState,
  type MoveAttempt,
  MoveInput,
  PageHeader,
  Pill,
  PipEmpty,
  type PipMood,
  PipSay,
  Segmented,
  type SegmentedOption,
  WIDE_QUERY,
} from '../../ui'
import { PieceShape } from '../../ui/Board/pieces'
import { openingPath } from '../aberturas/paths'
import { useOpeningName } from './openingName'
import { type ColorChoice, type GameController, type Notice, useGame } from './useGame'

function subscribeWide(notify: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const media = window.matchMedia(WIDE_QUERY)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

/** A tela larga do protótipo (a partir de 1024 px): o painel ganha o cartão dos jogadores e a tabela de lances. */
function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches,
  )
}

function levelLabel(level: number): string {
  return t('partida.level', { rating: levelInfo(level).label })
}

function Header({ subtitle, trailing, pre }: { subtitle: string; trailing?: ReactNode; pre?: boolean }) {
  return (
    <PageHeader
      className={pre ? 'pre' : undefined}
      title={t('partida.title')}
      subtitle={<span data-testid="game-subtitle">{subtitle}</span>}
      lead={<IconSquare icon="knight" variant="ink" />}
      trailing={trailing}
    />
  )
}

interface LevelPickerProps {
  value: number
  onChange: (level: number) => void
  disabled?: boolean
  className?: string
}

/** Os 8 adversários (PLY-01, RAT-01), escolhidos pelo rating. */
function LevelPicker({ value, onChange, disabled, className }: LevelPickerProps) {
  return (
    <fieldset className={cx('lvl', className)} aria-label={t('partida.levelGroup')} disabled={disabled}>
      {LEVELS.map(({ level, label }) => (
        <button
          key={level}
          type="button"
          aria-pressed={level === value}
          aria-label={t('partida.levelButton', { rating: label })}
          onClick={() => onChange(level)}
        >
          {label}
        </button>
      ))}
    </fieldset>
  )
}

/** O nome da abertura que está na mesa; tocar abre a aula dela, e a partida fica salva. */
function OpeningName({ moves, color }: { moves: readonly Move[]; color: Color }) {
  const opening = useOpeningName(moves, color)
  if (!opening) return null
  const to = openingPath(opening.openingId)
  return (
    <div className="btns" data-testid="game-opening">
      <Button
        variant="ghost"
        fit
        icon="book"
        to={opening.variation ? `${to}?variacao=${encodeURIComponent(opening.variation.id)}` : to}
      >
        {opening.variation
          ? t('partida.opening.variation', { name: opening.name, variation: opening.variation.name })
          : opening.name}
      </Button>
    </div>
  )
}

/** Os lances em notação algébrica com as letras em português (PLY-10): em linha no celular, em tabela na tela larga. */
function MoveList({ moves, wide }: { moves: readonly Move[]; wide: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const count = moves.length
  // O lance mais novo fica à vista quando a lista passa da altura da caixa.
  useEffect(() => {
    if (box.current && count > 0) box.current.scrollTop = box.current.scrollHeight
  }, [count])

  const cells: ReactNode[] = []
  let ply = 0
  for (const move of moves) {
    ply++
    if (ply % 2 === 1) cells.push(<b key={`n${ply}`}>{(ply + 1) / 2}.</b>, ' ')
    cells.push(
      <span key={`m${ply}`} className={ply === count ? 'cur' : undefined}>
        {sanPtBr(move.san)}
      </span>,
      ' ',
    )
  }
  const list = (
    <div ref={box} className={cx('game-moves', wide && 'mt')} data-testid="game-moves" data-plies={count}>
      {count === 0 ? <span className="mut">{t('partida.moves.none')}</span> : cells}
    </div>
  )
  if (!wide) {
    return (
      <div className="mv">
        <Icon name="list" />
        <span className="sr">{t('partida.moves.label')}</span>
        {list}
      </div>
    )
  }
  return (
    <Card>
      <div className="sh">
        <h2>
          <Icon name="list" />
          {t('partida.moves.title')}
        </h2>
        <span className="mut">{tn('partida.moves.count', Math.ceil(count / 2))}</span>
      </div>
      {list}
    </Card>
  )
}

function Player({ color, name, side, pill }: { color: Color; name: string; side: string; pill?: ReactNode }) {
  return (
    <div className="row sp">
      <div className="row">
        <span className={cx('av2', color === 'black' && 'b')}>
          <svg className={color === 'black' ? 'pcb' : 'pcw'} viewBox="0 0 40 40" aria-hidden="true">
            <PieceShape type="k" color={color === 'black' ? 'b' : 'w'} />
          </svg>
        </span>
        <span>
          <b>{name}</b>
          <br />
          <span className="mut">{side}</span>
        </span>
      </div>
      {pill}
    </div>
  )
}

/** Tela vazia: ninguém jogou ainda neste aparelho (MAS-08). */
function Empty({ onStart }: { onStart: () => void }) {
  return (
    <>
      <Header subtitle={t('partida.empty.subtitle')} />
      <PipEmpty
        mood="feliz"
        text={t('partida.pip.empty')}
        action={{ label: t('partida.empty.action'), onClick: onStart }}
      />
    </>
  )
}

interface SetupProps {
  last: GameDoc | null
  onStart: (color: ColorChoice, level: number) => void
}

/** A escolha de cor e de nível antes de a partida começar (PLY-01). */
function Setup({ last, onStart }: SetupProps) {
  const snapshot = useSnapshot()
  const [color, setColor] = useState<ColorChoice>(last?.humanColor ?? 'white')
  // Começa pelo nível da última partida; sem partida, pelo nível da própria pessoa (DA-02).
  const [level, setLevel] = useState(last?.level ?? snapshot.level)
  const colors: SegmentedOption<ColorChoice>[] = [
    { value: 'white', label: t('core.color.white') },
    { value: 'black', label: t('core.color.black') },
    { value: 'random', label: t('partida.setup.random'), icon: 'shuffle' },
  ]
  return (
    <div className="panel game-setup">
      <Header subtitle={t('partida.setup.subtitle')} />
      <PipSay mood="feliz">{t('partida.pip.setup')}</PipSay>
      <Card>
        <h2>{t('partida.setup.color')}</h2>
        <Segmented options={colors} value={color} onChange={setColor} label={t('partida.setup.color')} />
      </Card>
      <Card>
        <div className="sh">
          <h2>{t('partida.levelGroup')}</h2>
          <span className="mut" data-testid="setup-level">
            {levelLabel(level)}
          </span>
        </div>
        <LevelPicker value={level} onChange={setLevel} />
        <small className="mut">{t('partida.ratingNote')}</small>
      </Card>
      <Button arrow onClick={() => onStart(color, level)}>
        {t('partida.setup.start')}
      </Button>
    </div>
  )
}

function noticeText(notice: Notice, game: Game): string {
  const rating = levelInfo(game.doc.level).label
  if (game.finish !== null) return t('partida.notice.finishing')
  switch (notice.kind) {
    case 'cpuMoved':
      return t('partida.notice.cpuMoved', { move: sanPtBr(notice.move.san) })
    case 'hint':
      return t('partida.notice.hint', { move: describeMove(notice.move) })
    case 'resumed':
      return t('partida.notice.resumed', { rating, toMove: t(`core.toMove.${turnOf(game.pos)}`) })
    case 'start':
      return t('partida.notice.start', { rating })
    default:
      return t(`partida.notice.${notice.kind}`)
  }
}

/** A partida em andamento: tabuleiro, nível, lances, recado e os botões de dica, voltar e desistir. */
function Playing({ control, game }: { control: GameController; game: Game }) {
  const wide = useWide()
  const { doc, pos } = game
  const myTurn = humanToMove(game)
  const cpuColor: Color = doc.humanColor === 'white' ? 'black' : 'white'
  const { hint } = control
  const turnPill = myTurn ? (
    <Pill volt>{t('partida.turn.you')}</Pill>
  ) : control.thinking ? (
    <Pill icon="cpu">{t('partida.turn.cpu')}</Pill>
  ) : null

  return (
    <div className="split game">
      <Board
        fen={pos.fen}
        orientation={doc.humanColor}
        movable={myTurn}
        dests={myTurn ? legalDests(pos) : undefined}
        // Com a dica na tela, só as casas dela ficam pintadas (PLY-07).
        lastMove={hint ? null : (doc.moves[doc.moves.length - 1] ?? null)}
        highlights={hint ? [hint.from, hint.to] : undefined}
        arrow={hint ? { from: hint.from, to: hint.to } : null}
        label={t('partida.board', { toMove: t(`core.toMove.${turnOf(pos)}`) })}
        announcement={control.announcement}
        onMoveAttempt={(attempt: MoveAttempt) =>
          control.attempt(`${attempt.from}${attempt.to}${attempt.promotion ?? ''}`)
        }
        onIllegalAttempt={control.refuse}
        // O lance que encerra a partida toca o resultado, não o da peça.
        quiet={game.finish !== null}
      />
      <div className="panel">
        <Header
          pre
          subtitle={levelLabel(doc.level)}
          // o lugar do selo tem sempre a largura do maior: o título não quebra diferente a cada lance
          trailing={
            <span className="turn-slot" data-reserve={t('partida.turn.cpu')} data-testid="game-turn">
              {turnPill}
            </span>
          }
        />
        <LevelPicker className="pre" value={doc.level} onChange={control.changeLevel} disabled={game.finish !== null} />
        {wide ? (
          <Card>
            <Player
              color={cpuColor}
              name={t('partida.players.cpu')}
              side={t('partida.players.cpuSide', {
                color: t(`core.color.${cpuColor}`),
                rating: levelInfo(doc.level).label,
              })}
              pill={control.thinking ? <Pill icon="cpu">{t('partida.turn.cpu')}</Pill> : null}
            />
            <hr className="hr" />
            <Player
              color={doc.humanColor}
              name={t('partida.players.you')}
              side={t(`core.color.${doc.humanColor}`)}
              pill={myTurn ? <Pill volt>{t('partida.turn.you')}</Pill> : null}
            />
          </Card>
        ) : null}
        <MoveList moves={game.moves} wide={wide} />
        {control.engineFailed ? (
          // O aviso da falha fica no lugar do recado: "pensando" já não é verdade (PLY-09).
          <Feedback tone="no" icon="cpu" role="alert" className="game-ask game-failed">
            <span className="game-ask-text">{t('partida.engineFailed')}</span>
            <span className="btns">
              <Button fit icon="sync" onClick={control.retry}>
                {t('partida.retry')}
              </Button>
            </span>
          </Feedback>
        ) : (
          <Feedback tone="info" icon="cpu" role="status">
            <span
              className="game-notice"
              data-reserve={t('partida.notice.start', { rating: levelInfo(doc.level).label })}
              data-testid="game-notice"
            >
              <span>{noticeText(control.notice, game)}</span>
            </span>
          </Feedback>
        )}
        {control.confirmingResign ? (
          <Feedback tone="no" icon="flag" role="status" className="game-ask">
            {t('partida.resignConfirm')}
            <span className="btns">
              <Button variant="ghost" fit onClick={control.cancelResign}>
                {t('partida.no')}
              </Button>
              <Button fit onClick={control.confirmResign}>
                {t('partida.yes')}
              </Button>
            </span>
          </Feedback>
        ) : null}
        <MoveInput onSubmit={control.typed} disabled={!myTurn} />
        <div className="btns">
          <Button
            variant="ghost"
            icon="bulb"
            // Na vez do computador o botão não muda de cara (piscava a cada lance); o toque não faz nada.
            disabled={game.finish !== null || control.hinting || control.engineFailed}
            onClick={control.askHint}
          >
            {t('partida.hint')}
          </Button>
          {doc.allowTakeback ? (
            <Button variant="ghost" icon="undo" disabled={!canTakeback(game)} onClick={control.back}>
              {t('partida.takeback')}
            </Button>
          ) : null}
          <Button variant="ghost" icon="flag" disabled={game.finish !== null} onClick={control.askResign}>
            {t('partida.resign')}
          </Button>
        </div>
        {/* depois dos botões: o nome aparece no meio da partida e não pode empurrar o que se usa a cada lance */}
        <OpeningName moves={game.moves} color={doc.humanColor} />
      </div>
    </div>
  )
}

const RESULT_MOOD: Record<'win' | 'loss' | 'draw', PipMood> = { win: 'feliz', loss: 'errou', draw: 'piscando' }

interface ResultProps {
  game: Game
  streak: number | null
  onAgain: () => void
}

/** Fim de partida: o resultado e o motivo (PLY-04), a atividade do dia e os lances (PLY-10). */
function Result({ game, streak, onAgain }: ResultProps) {
  const wide = useWide()
  const { doc, finish } = game
  if (finish === null) return null
  return (
    <div className="split game game-done">
      <Board
        fen={game.pos.fen}
        orientation={doc.humanColor}
        lastMove={doc.moves[doc.moves.length - 1] ?? null}
        label={t('partida.boardOver')}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={<span data-testid="game-result">{t(`core.result.${finish.result}`)}</span>}
          subtitle={<span data-testid="game-reason">{t(`core.reason.${finish.reason}`)}</span>}
          lead={<IconSquare icon={finish.result === 'win' ? 'trophy' : 'knight'} variant="ink" />}
          trailing={<Pill icon="level">{levelLabel(doc.level)}</Pill>}
        />
        <PipSay mood={RESULT_MOOD[finish.result]} tone={finish.result === 'win' ? 'ok' : 'plain'}>
          {t(`partida.pip.${finish.result}`, { rating: levelInfo(doc.level).label })}
        </PipSay>
        {streak === null ? (
          <Feedback tone="no" icon="shield" role="alert">
            {t('partida.result.notSaved')}
          </Feedback>
        ) : (
          <Card night>
            <div className="row">
              <span className="flm">
                <Icon name="flame" />
              </span>
              <div className="big" data-testid="game-streak">
                {tn('partida.result.streak', streak)}
              </div>
            </div>
          </Card>
        )}
        <OpeningName moves={game.moves} color={doc.humanColor} />
        <MoveList moves={game.moves} wide={wide} />
        <div className="btns">
          <Button arrow onClick={onAgain}>
            {t('partida.result.again')}
          </Button>
          <Button variant="ghost" icon="home" to="/app">
            {t('partida.result.home')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function GameScreen() {
  const control = useGame()
  const { phase, game } = control
  if (phase === 'empty') return <Empty onStart={control.openSetup} />
  if (phase === 'setup') return <Setup last={control.last} onStart={control.start} />
  if (phase === 'playing' && game) return <Playing control={control} game={game} />
  if (phase === 'finished' && game) return <Result game={game} streak={control.streak} onAgain={control.openSetup} />
  return <LoadState state="loading" />
}

/** Jogar contra o computador (`/app/jogar`). */
export function Partida() {
  const { owner } = useStoreStatus()
  // Outra conta é outra partida: nada da anterior sobra na tela.
  return <GameScreen key={owner} />
}
