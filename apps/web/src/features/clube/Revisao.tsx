import './clube.css'
import { describeMove, legalDests, positionFromFen, type Snapshot, tryUci, turnOf } from '@pawnly/core'
import { useState } from 'react'
import { t, tn } from '../../lib/i18n'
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
  PipEmpty,
  PipSay,
} from '../../ui'
import { readTyped } from './typed'

type Item = Snapshot['review'][number]

/** Uma posição errada antes, para resolver de novo. O resultado só é gravado quando a pessoa segue. */
function Position({ item, left, onDone }: { item: Item; left: number; onDone: (clean: boolean) => void }) {
  const opened = positionFromFen(item.fen)
  const [result, setResult] = useState<{ fen: string; move: string; said: string } | null>(null)
  const [missed, setMissed] = useState(false)
  if (!opened.ok) return <LoadState state="error" />
  const position = opened.pos

  const attempt = (uci: string): boolean => {
    if (result) return false
    const played = tryUci(position, uci)
    if (!played.ok || !item.expected.includes(uci)) {
      setMissed(true)
      return false
    }
    setResult({ fen: played.pos.fen, move: uci, said: describeMove(played.move) })
    return true
  }
  const answer = item.expected[0] ?? ''

  return (
    <div className="split">
      <Board
        fen={result?.fen ?? position.fen}
        orientation={turnOf(position)}
        movable={result === null}
        dests={legalDests(position)}
        lastMove={result?.move ?? null}
        arrow={missed && !result ? answer.slice(0, 4) : null}
        label={t('clube.review.board')}
        announcement={result?.said ?? ''}
        onMoveAttempt={(move: MoveAttempt) => void attempt(`${move.from}${move.to}${move.promotion ?? ''}`)}
        onIllegalAttempt={() => setMissed(true)}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={t('clube.review.title')}
          subtitle={tn('clube.review.left', left)}
          lead={<IconSquare icon="sync" />}
          trailing={<IconButton icon="x" label={t('clube.close')} to="/app" />}
        />
        {result ? (
          <PipSay mood="feliz" tone="ok">
            {t(missed ? 'clube.review.pip.again' : 'clube.review.pip.clean')}
          </PipSay>
        ) : (
          <PipSay mood={missed ? 'pensando' : 'feliz'}>
            {t(missed ? 'clube.review.pip.arrow' : 'clube.review.pip.ask')}
          </PipSay>
        )}
        <MoveInput onSubmit={(text) => attempt(readTyped(text, position) ?? '')} disabled={result !== null} />
        {result ? (
          <Button arrow onClick={() => onDone(!missed)}>
            {t('clube.review.next')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function Revisao() {
  const status = useStoreStatus()
  const snapshot = useSnapshot()
  if (!status.ready) return <LoadState state="loading" />
  const due = snapshot.review.filter((item) => item.due <= snapshot.today)
  const item = due[0]
  if (!item) {
    return (
      <PipEmpty
        mood="sono"
        text={t('clube.review.pip.empty')}
        action={{ label: t('clube.back'), to: '/app', icon: 'home' }}
      />
    )
  }
  return (
    <Position
      key={`${item.key} ${item.due}`}
      item={item}
      left={due.length}
      onDone={(clean) => void appendEvent('review.solved', { key: item.key, clean })}
    />
  )
}
