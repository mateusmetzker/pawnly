import {
  consequenceOf,
  legalDests,
  outcome,
  type Position,
  piecesOf,
  positionFromFen,
  START_FEN,
  startPosition,
  tryUci,
  turnOf,
} from '@pawnly/core'
import { useState } from 'react'
import { t } from '../../lib/i18n'
import { Board, Button, CtaButton, type MoveAttempt, PipSay } from '../../ui'
import { Character, type CharacterPiece } from '../../ui/Pip/characters'
import { APP } from './links'
import { Rich } from './Rich'

export const CAST: readonly CharacterPiece[] = ['n', 'b', 'p', 'q', 'r', 'k']

export const uciOf = (move: MoveAttempt) => `${move.from}${move.to}${move.promotion ?? ''}`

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

/** O topo: o convite, o tabuleiro de verdade e o elenco sobre a fileira. */
export function Hero() {
  return (
    <section id="inicio" className="hero">
      <div className="wrap chero">
        <div className="htop">
          <p className="kicker">{t('landing.hero.kicker')}</p>
          <h1>
            <Rich text={t('landing.hero.title')} as="em" />
          </h1>
          <p className="lead">{t('landing.hero.lead')}</p>
          <div className="ctas">
            <CtaButton arrow to="#ajudar">
              {t('landing.hero.contribute')}
            </CtaButton>
            <CtaButton variant="ghost" to={APP.home}>
              {t('landing.hero.start')}
            </CtaButton>
          </div>
        </div>
        <FreeBoard />
      </div>
      <ul className="lineup" aria-label={t('landing.hero.castLabel')}>
        {CAST.map((piece) => (
          <li key={piece}>
            <Character piece={piece} />
            <span>{t(`clube.cast.${piece}.name`)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
