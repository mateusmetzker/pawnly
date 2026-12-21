import {
  consequenceOf,
  dailyPuzzle,
  legalDests,
  outcome,
  PIP_STAGES,
  type Position,
  piecesOf,
  positionFromFen,
  START_FEN,
  startPosition,
  tryUci,
  turnOf,
} from '@pawnly/core'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { t } from '../../lib/i18n'
import { useLesson, useSnapshot } from '../../lib/store'
import { Board, Button, CtaButton, type MoveAttempt, PipSay } from '../../ui'
import { Character, type CharacterPiece } from '../../ui/Pip/characters'
import { Dressed } from '../clube/Caderno'
import { ControladorDaAula } from '../trilha/aula/controlador'
import { meiosDoNavegador } from '../trilha/aula/meios'
import { Palco } from '../trilha/aula/Palco'
import { APP, useAppPath } from './links'
import { Rich } from './Rich'
import { SectionHead } from './sections'

/** As seções do clube na apresentação: o topo jogável, a aula com voz, o lance do dia, os colegas e o código. */

const uciOf = (move: MoveAttempt) => `${move.from}${move.to}${move.promotion ?? ''}`
const CAST: CharacterPiece[] = ['p', 'n', 'b', 'r', 'q', 'k']

/**
 * Um tabuleiro livre, em que a pessoa joga os dois lados e o Pip diz o que ficou solto. O fim da
 * partida é o do core (mate, afogamento e empates): o tabuleiro trava e oferece recomeçar.
 */
export function FreeBoard({ start = START_FEN }: { start?: string }) {
  const fresh = (): { pos: Position; last: string | null; risk: string | null } => {
    const opened = positionFromFen(start)
    return { pos: opened.ok ? opened.pos : startPosition(), last: null, risk: null }
  }
  const [game, setGame] = useState(fresh)

  const play = (move: MoveAttempt) => {
    const uci = uciOf(move)
    const cost = consequenceOf(game.pos, uci)
    const played = tryUci(game.pos, uci)
    if (!played.ok) return
    const risk = cost.kind === 'captured' || cost.kind === 'mate' || cost.kind === 'loses' ? cost : null
    setGame({
      pos: played.pos,
      last: uci,
      risk: risk ? t(`landing.clube.hero.${risk.kind}`, { square: risk.reply.to }) : null,
    })
  }
  const turn = turnOf(game.pos)
  const end = outcome(game.pos)
  const result = !end.over
    ? null
    : t(`landing.clube.hero.over.${end.reason === 'checkmate' ? `mate_${end.winner}` : end.reason}`)
  // No mate, o rei que levou fica marcado.
  const mated =
    end.over && end.reason === 'checkmate'
      ? piecesOf(game.pos).find((piece) => piece.type === 'k' && piece.color === turn)?.square
      : undefined

  return (
    <div className="cplay">
      <PipSay mood={result ? 'vitoria' : game.risk ? 'pensando' : 'feliz'} tone={result ? 'ok' : 'plain'}>
        {result ?? game.risk ?? t(turn === 'white' ? 'landing.clube.hero.white' : 'landing.clube.hero.black')}
      </PipSay>
      <Board
        inset
        fen={game.pos.fen}
        movable={!end.over}
        dests={legalDests(game.pos)}
        lastMove={game.last}
        mated={mated ?? null}
        label={t('landing.clube.hero.board')}
        announcement={result ?? ''}
        onMoveAttempt={play}
      />
      {game.pos.fen !== start ? (
        <Button variant={end.over ? undefined : 'ghost'} icon="undo" onClick={() => setGame(fresh())}>
          {t('landing.clube.hero.restart')}
        </Button>
      ) : null}
    </div>
  )
}

/** O topo: o Pip e um tabuleiro de verdade. */
export function Hero() {
  return (
    <section id="inicio" className="hero">
      <div className="wrap chero">
        <div className="htop">
          <h1>
            <Rich text={t('landing.hero.title')} as="em" />
          </h1>
          <div className="hside">
            <p className="lead">{t('landing.clube.hero.lead')}</p>
            <div className="ctas">
              <CtaButton arrow to={APP.home}>
                {t('landing.hero.start')}
              </CtaButton>
              <CtaButton variant="ghost" to="#telas">
                {t('landing.hero.screens')}
              </CtaButton>
            </div>
            <p className="fine">{t('landing.hero.fine')}</p>
          </div>
        </div>
        <FreeBoard />
      </div>
    </section>
  )
}

/** A primeira aula, com o Pip falando: só começa quando a pessoa pede. */
function LessonVoice() {
  const lesson = useLesson('o-peao')
  const [controlador] = useState(() => new ControladorDaAula(meiosDoNavegador))
  const estado = useSyncExternalStore(controlador.assinar, controlador.ler)
  useEffect(() => () => controlador.desligar(), [controlador])
  const step = lesson.data?.steps[0]
  const opened = step ? positionFromFen(step.fen) : null
  if (!step || !opened?.ok) return null
  const falas = step.aula ? [...step.aula.explica, step.aula.vez] : []

  return (
    <div className="caula rv">
      <Board
        inset
        fen={opened.pos.fen}
        label={t('landing.clube.aula.board')}
        overlay={step.aula ? <Palco estado={estado} fen={opened.pos.fen} orientacao="white" /> : null}
      />
      <div className="caula-fala">
        <p className="aula-legenda">
          {estado.fala
            ? estado.palavras.map((palavra, i) => (
                <span key={palavra.inicio} className={i < estado.ditas ? 'dita' : undefined}>
                  {palavra.texto}{' '}
                </span>
              ))
            : step.instruction}
        </p>
        {falas.length > 0 ? (
          <>
            <div className="btns">
              <Button fit icon="play" onClick={() => controlador.dizer(falas)}>
                {t('landing.clube.aula.listen')}
              </Button>
              {estado.falando ? (
                <Button variant="ghost" fit onClick={() => controlador.pausar()}>
                  {t(estado.pausado ? 'trilha.aula.continuar' : 'trilha.aula.pausar')}
                </Button>
              ) : null}
            </div>
            <small>{t('landing.clube.aula.voice')}</small>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function AulaSection() {
  return (
    <section id="aula" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.clube.aula.title')} lead={t('landing.clube.aula.lead')} />
        <LessonVoice />
      </div>
    </section>
  )
}

/** O lance do dia na própria página: o mesmo mate em 1 que está no app hoje. */
export function LanceSection() {
  const appPath = useAppPath()
  const { today } = useSnapshot()
  const puzzle = dailyPuzzle(today)
  const opened = positionFromFen(puzzle.fen)
  const [result, setResult] = useState<{ fen: string; move: string } | null>(null)
  const [wrong, setWrong] = useState(false)
  if (!opened.ok) return null
  const position = opened.pos

  const attempt = (move: MoveAttempt) => {
    const uci = uciOf(move)
    const played = tryUci(position, uci)
    if (played.ok && played.move.mate) setResult({ fen: played.pos.fen, move: uci })
    else setWrong(true)
  }

  return (
    <section id="lance" className="sec">
      <div className="wrap csplit">
        <div>
          <SectionHead title={t('landing.clube.lance.title')} lead={t('landing.clube.lance.lead')} />
          <PipSay mood={result ? 'vitoria' : wrong ? 'pensando' : 'feliz'} tone={result ? 'ok' : 'plain'}>
            {t(
              result
                ? 'landing.clube.lance.solved'
                : wrong
                  ? 'landing.clube.lance.wrong'
                  : turnOf(position) === 'white'
                    ? 'landing.clube.lance.white'
                    : 'landing.clube.lance.black',
            )}
          </PipSay>
          <div className="btns">
            <Button to={appPath(APP.daily)} arrow>
              {t('landing.clube.lance.cta')}
            </Button>
          </div>
        </div>
        <Board
          inset
          fen={result?.fen ?? position.fen}
          orientation={turnOf(position)}
          movable={result === null}
          dests={legalDests(position)}
          lastMove={result?.move ?? null}
          label={t('landing.clube.lance.board')}
          onMoveAttempt={attempt}
        />
      </div>
    </section>
  )
}

/** Os colegas, o caderno e o Pip que evolui. */
export function ColegasSection() {
  const appPath = useAppPath()
  const [stage, setStage] = useState(0)
  const item = PIP_STAGES[stage] ?? PIP_STAGES[0]
  return (
    <section id="colegas" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.clube.colegas.title')} lead={t('landing.clube.colegas.lead')} />
        <ul className="celenco rv">
          {CAST.map((piece) => (
            <li key={piece}>
              <Character piece={piece} />
              <b>{t(`clube.cast.${piece}.name`)}</b>
              <small>{t(`clube.cast.${piece}.line`)}</small>
            </li>
          ))}
        </ul>
        <div className="csplit cfases rv">
          <div>
            <h3>{t('landing.clube.colegas.stagesTitle')}</h3>
            <p>{t('landing.clube.colegas.stagesText')}</p>
            <div className="seg2">
              {PIP_STAGES.map((entry, index) => (
                <button type="button" key={entry.id} aria-pressed={index === stage} onClick={() => setStage(index)}>
                  {t(`clube.stages.name.${entry.id}`)}
                </button>
              ))}
            </div>
            <div className="btns">
              <Button to={appPath(APP.album)} variant="ghost" icon="book">
                {t('landing.clube.colegas.cta')}
              </Button>
            </div>
          </div>
          <figure className="cprovador">
            <Dressed stage={stage} />
            <figcaption>{t(`clube.stages.name.${item.id}`)}</figcaption>
          </figure>
        </div>
      </div>
    </section>
  )
}

/** O que está aberto, sem prometer um endereço que ainda não existe. */
export function CodigoSection() {
  return (
    <section id="codigo" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.clube.codigo.title')} lead={t('landing.clube.codigo.lead')} />
        <dl className="cabertos rv">
          {(['code', 'content', 'pieces', 'engine'] as const).map((key) => (
            <div key={key}>
              <dt>{t(`landing.clube.codigo.${key}.what`)}</dt>
              <dd>{t(`landing.clube.codigo.${key}.license`)}</dd>
            </div>
          ))}
        </dl>
        <div className="btns">
          <Button to="/licencas" variant="ghost" icon="scale">
            {t('landing.clube.codigo.cta')}
          </Button>
        </div>
      </div>
    </section>
  )
}
