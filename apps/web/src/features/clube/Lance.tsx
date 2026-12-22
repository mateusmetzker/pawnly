import './clube.css'
import { dailyPuzzle, describeMove, legalDests, positionFromFen, tryUci, turnOf } from '@pawnly/core'
import { useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { play } from '../../lib/sound'
import { appendEvent, useSnapshot, useStoreStatus } from '../../lib/store'
import {
  Board,
  Button,
  IconButton,
  IconSquare,
  LoadState,
  type MoveAttempt,
  MoveInput,
  PageHeader,
  PipSay,
} from '../../ui'
import { readTyped } from './typed'

const SECONDS = 60

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** O lance do dia (CLB-08): um mate em 1, com um minuto no relógio a partir do primeiro lance tentado. */
function Daily({ today }: { today: string }) {
  const puzzle = dailyPuzzle(today)
  const opened = positionFromFen(puzzle.fen)
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [left, setLeft] = useState(SECONDS)
  const [result, setResult] = useState<{ fen: string; move: string; said: string; seconds: number } | null>(null)
  const [wrong, setWrong] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (result) return
    const timer = setInterval(() => {
      setLeft(Math.max(0, SECONDS - Math.floor((Date.now() - startedAt) / 1000)))
    }, 250)
    return () => clearInterval(timer)
  }, [result, startedAt])

  if (!opened.ok) return <LoadState state="error" />
  const position = opened.pos

  const attempt = (uci: string): boolean => {
    if (result) return false
    const played = tryUci(position, uci)
    if (!played.ok || !played.move.mate) {
      setWrong(true)
      return false
    }
    const seconds = Math.round((Date.now() - startedAt) / 1000)
    play('vitoria')
    setResult({ fen: played.pos.fen, move: uci, said: describeMove(played.move), seconds })
    void appendEvent('daily.solved', { puzzleId: puzzle.id, seconds: Math.min(seconds, 86400) }).catch(() =>
      setFailed(true),
    )
    return true
  }

  return (
    <div className="split">
      <Board
        fen={result?.fen ?? position.fen}
        orientation={turnOf(position)}
        movable={result === null}
        quiet={result !== null}
        dests={legalDests(position)}
        lastMove={result?.move ?? null}
        label={t('clube.daily.board')}
        announcement={result?.said ?? ''}
        onMoveAttempt={(move: MoveAttempt) => void attempt(`${move.from}${move.to}${move.promotion ?? ''}`)}
        onIllegalAttempt={() => setWrong(true)}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={t('clube.daily.title')}
          subtitle={t(turnOf(position) === 'white' ? 'clube.daily.white' : 'clube.daily.black')}
          lead={<IconSquare icon="clock" />}
          trailing={<IconButton icon="x" label={t('clube.close')} to="/app" />}
        />
        <div className="relogio pre" role="timer" aria-label={t('clube.daily.clock')}>
          {clock(result ? Math.max(0, SECONDS - result.seconds) : left)}
        </div>
        {result ? (
          <PipSay mood="feliz" tone="ok">
            {t('clube.daily.pip.solved', { seconds: result.seconds })}
          </PipSay>
        ) : wrong ? (
          <PipSay mood="pensando">{t('clube.daily.pip.wrong')}</PipSay>
        ) : (
          <PipSay mood="feliz">{left > 0 ? t('clube.daily.pip.go') : t('clube.daily.pip.late')}</PipSay>
        )}
        {failed ? <p role="alert">{t('clube.saveFailed')}</p> : null}
        <MoveInput onSubmit={(text) => attempt(readTyped(text, position) ?? '')} disabled={result !== null} />
        {result ? (
          <Button to="/app" arrow>
            {t('clube.back')}
          </Button>
        ) : (
          <Button
            variant="ghost"
            icon="undo"
            onClick={() => {
              setStartedAt(Date.now())
              setLeft(SECONDS)
              setWrong(false)
            }}
          >
            {t('clube.daily.restart')}
          </Button>
        )}
      </div>
    </div>
  )
}

export function Lance() {
  const status = useStoreStatus()
  const snapshot = useSnapshot()
  if (!status.ready) return <LoadState state="loading" />
  return <Daily key={snapshot.today} today={snapshot.today} />
}
