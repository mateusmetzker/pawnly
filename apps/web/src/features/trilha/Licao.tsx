import './trilha.css'
import {
  checkStepMove,
  consequenceOf,
  describeMove,
  type Lesson,
  type LockInfo,
  legalDests,
  lockInfo,
  parseTypedMove,
  parseUci,
  positionFromFen,
  resumeStep,
  STEP_ADVANCE_MS,
  stepTitle,
  tryUci,
  turnOf,
} from '@pawnly/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { t, tn } from '../../lib/i18n'
import { play } from '../../lib/sound'
import { appendEvent, useLesson, useSnapshot, useStoreStatus, useTrail } from '../../lib/store'
import {
  Board,
  Button,
  Card,
  Feedback,
  Icon,
  IconButton,
  IconSquare,
  isIconName,
  ListRow,
  LoadState,
  type MoveAttempt,
  MoveInput,
  PageHeader,
  Pill,
  PipEmpty,
  PipSay,
  ProgressBar,
} from '../../ui'
import './aula/aula.css'
import { Narracao } from './aula/Narracao'
import { Palco } from './aula/Palco'
import { useAula } from './aula/useAula'
import { findLesson, lessonPath, type PlacedLesson } from './trail'

type Feedbacks =
  { kind: 'ok'; text: string } | { kind: 'hint'; text: string } | { kind: 'unreadable' } | { kind: 'saveFailed' } | null

interface Run {
  /** O passo na tela, a partir de 0. */
  index: number
  /** `playing`: espera o lance. `advancing`: acertou e o próximo passo vem em seguida. `done`: lição concluída. */
  phase: 'playing' | 'advancing' | 'done'
  /** A posição depois do lance certo; `null` mostra a posição do passo. */
  playedFen: string | null
  lastMove: string | null
  /** A casa de destino que a dica aponta. */
  target: string | null
  announcement: string
  feedback: Feedbacks
  /** O lance errado sendo mostrado no tabuleiro, com a resposta do adversário (CLB-06). */
  preview: { fen: string; lastMove: string; said: string | null } | null
}

/** Quanto tempo o lance errado e a resposta ficam no tabuleiro antes de a posição voltar. */
const REPLY_MS = 700
const BACK_MS = 2200

/** Um passo novo. A frase do último lance fica na região do leitor de tela até o próximo lance. */
function freshRun(index: number, announcement = ''): Run {
  return {
    index,
    phase: 'playing',
    playedFen: null,
    lastMove: null,
    target: null,
    announcement,
    feedback: null,
    preview: null,
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

interface LessonRunProps {
  lesson: Lesson
  placed: PlacedLesson | undefined
  startStep: number
}

/** Uma lição em andamento: o tabuleiro, a instrução do passo, o contador e as respostas do Pip. */
function LessonRun({ lesson, placed, startStep }: LessonRunProps) {
  const [run, setRun] = useState<Run>(() => freshRun(startStep))
  const snapshot = useSnapshot()
  const trail = useTrail()
  const alive = useRef(true)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (timer.current !== null) clearTimeout(timer.current)
      for (const pending of previewTimers.current) clearTimeout(pending)
    }
  }, [])

  const aula = useAula(lesson, run.index)
  /** Os passos em que já houve erro nesta visita: a revisão guarda o primeiro. */
  const missed = useRef(new Set<number>())
  const previewTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  const stopPreview = () => {
    for (const timer of previewTimers.current) clearTimeout(timer)
    previewTimers.current = []
  }
  const total = lesson.steps.length
  const step = lesson.steps[run.index]
  const position = useMemo(() => {
    const opened = step ? positionFromFen(step.fen) : null
    return opened?.ok ? opened.pos : null
  }, [step])

  if (run.phase === 'done') {
    const next = trail.data ? findLesson(trail.data, snapshot.lessons.next) : undefined
    return (
      <div className="lesson-done">
        <PageHeader title={t('trilha.licao.doneTitle')} subtitle={lesson.title} />
        <PipSay mood="feliz" tone="ok" size="lg">
          {t('trilha.licao.pip.done')}
        </PipSay>
        <Card night>
          <div className="big" data-testid="lesson-streak">
            {tn('trilha.licao.streak', snapshot.streak.current)}
          </div>
        </Card>
        <div className="btns">
          {next ? (
            <Button to={lessonPath(next.lesson.id)} arrow>
              {t('trilha.licao.next', { title: next.lesson.title })}
            </Button>
          ) : null}
          <Button variant="ghost" to="/app/trilha" icon="trail">
            {t('trilha.licao.back')}
          </Button>
        </div>
      </div>
    )
  }

  if (!step || !position) return <LoadState state="error" />

  /** Grava o último passo e a conclusão; só então, e nunca antes de `wait` ms, mostra a lição concluída. */
  const finish = async (wait: number) => {
    try {
      const saved = (async () => {
        await appendEvent('lesson.step_done', { lessonId: lesson.id, step: run.index })
        // A lição só aparece como concluída depois de o evento estar gravado no aparelho (N2).
        await appendEvent('lesson.completed', { lessonId: lesson.id })
      })()
      await Promise.all([saved, delay(wait)])
      if (alive.current) setRun((current) => ({ ...current, phase: 'done' }))
    } catch {
      if (alive.current) setRun((current) => ({ ...current, feedback: { kind: 'saveFailed' } }))
    }
  }

  const playExpected = (uci: string) => {
    const played = tryUci(position, uci)
    if (!played.ok) return
    const isLast = run.index === total - 1
    if (missed.current.delete(run.index)) {
      // Sem conseguir gravar, a lição segue: só a revisão fica sem essa posição.
      void appendEvent('mistake.made', {
        source: 'lesson',
        refId: lesson.id,
        step: run.index,
        fen: position.fen,
        expected: step.expected,
      }).catch(() => undefined)
    }
    if (step.aula) aula.controlador.dizer([step.aula.acerto])
    stopPreview()
    setRun({
      index: run.index,
      preview: null,
      phase: 'advancing',
      playedFen: played.pos.fen,
      lastMove: uci,
      target: null,
      announcement: describeMove(played.move),
      feedback: { kind: 'ok', text: step.aula?.acerto.texto ?? step.success },
    })
    if (isLast) {
      play('vitoria')
      void finish(STEP_ADVANCE_MS)
      return
    }
    void appendEvent('lesson.step_done', { lessonId: lesson.id, step: run.index })
    const nextIndex = run.index + 1
    const spoken = describeMove(played.move)
    timer.current = setTimeout(() => {
      if (alive.current) setRun(freshRun(nextIndex, spoken))
    }, STEP_ADVANCE_MS)
  }

  /** Lance diferente do esperado, legal ou não: a peça fica onde estava e vem a dica (LES-04). */
  const showHint = (target: string | null = null) => {
    if (step.aula) aula.controlador.dizer([step.aula.dica])
    setRun((current) => ({ ...current, target, feedback: { kind: 'hint', text: step.aula?.dica.texto ?? step.hint } }))
  }

  /** Mostra no tabuleiro o que o lance errado custa, pelas regras; a posição volta sozinha. */
  const showConsequence = (uci: string) => {
    const result = consequenceOf(position, uci)
    if (result.kind === 'illegal' || result.kind === 'quiet') return
    const victim = result.reply.captured
    const said = t(`trilha.licao.consequence.${result.kind}`, {
      piece: victim ? t(`trilha.licao.piece.${victim}`) : '',
      square: result.reply.to,
    })
    const index = run.index
    const at = (preview: Run['preview']) =>
      setRun((current) => (current.index === index && current.phase === 'playing' ? { ...current, preview } : current))
    stopPreview()
    at({ fen: result.after.fen, lastMove: uci, said })
    previewTimers.current = [
      setTimeout(() => at({ fen: result.final.fen, lastMove: result.reply.uci, said }), REPLY_MS),
      setTimeout(() => at(null), BACK_MS),
    ]
  }

  /** Um erro não custa nada agora (LES-04); o passo entra na revisão quando for resolvido. */
  const miss = (uci?: string) => {
    missed.current.add(run.index)
    showHint()
    if (uci) showConsequence(uci)
  }

  const onAttempt = (uci: string) => {
    if (run.phase !== 'playing' || run.preview) return
    if (checkStepMove(step, uci) === 'expected') playExpected(uci)
    else miss(uci)
  }

  const onTyped = (text: string): boolean => {
    if (run.phase !== 'playing') return false
    const typed = parseTypedMove(text, position)
    if (!typed.ok) {
      if (typed.reason === 'unreadable') setRun((current) => ({ ...current, feedback: { kind: 'unreadable' } }))
      else {
        play('ilegal')
        miss()
      }
      return false
    }
    onAttempt(typed.move.uci)
    return checkStepMove(step, typed.move.uci) === 'expected'
  }

  const stepNumber = run.index + 1
  const playing = run.phase === 'playing'
  const expected = parseUci(step.expected[0] ?? '')

  return (
    <div className="split lesson">
      <Board
        fen={run.preview?.fen ?? run.playedFen ?? position.fen}
        orientation={turnOf(position)}
        movable={playing && !run.preview}
        dests={legalDests(position)}
        lastMove={run.preview?.lastMove ?? run.lastMove}
        target={run.target}
        label={t('trilha.licao.board', { title: lesson.title, step: stepNumber })}
        announcement={run.announcement}
        quiet={run.index === total - 1 && run.phase === 'advancing'}
        onMoveAttempt={(attempt: MoveAttempt) => onAttempt(`${attempt.from}${attempt.to}${attempt.promotion ?? ''}`)}
        overlay={
          aula.aula && playing && !run.preview ? (
            <Palco estado={aula.estado} fen={position.fen} orientacao={turnOf(position)} />
          ) : null
        }
        onIllegalAttempt={() => miss()}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={lesson.title}
          subtitle={<span data-testid="lesson-step">{t('trilha.licao.step', { step: stepNumber, total })}</span>}
          lead={<IconSquare icon={isIconName(lesson.icon) ? lesson.icon : 'board'} />}
          trailing={
            <>
              {placed ? (
                <Pill icon="cap" className="lesson-pos">
                  {t('trilha.licao.position', { number: placed.number, level: placed.level.title })}
                </Pill>
              ) : null}
              <IconButton icon="x" label={t('trilha.licao.close')} to="/app/trilha" />
            </>
          }
        />
        <ProgressBar
          className="pre"
          value={run.phase === 'advancing' ? stepNumber : run.index}
          max={total}
          label={t('trilha.licao.progress')}
        />
        <Card>
          <p className="lesson-instruction">{step.instruction}</p>
        </Card>
        <Narracao aula={aula} />
        {run.feedback?.kind === 'ok' ? (
          <PipSay mood="feliz" tone="ok">
            {run.feedback.text}
          </PipSay>
        ) : null}
        {run.preview?.said ? (
          <Feedback tone="no" icon="bolt" role="status">
            {run.preview.said}
          </Feedback>
        ) : null}
        {run.feedback?.kind === 'hint' ? <PipSay mood="pensando">{run.feedback.text}</PipSay> : null}
        {run.feedback?.kind === 'unreadable' ? (
          <Feedback tone="info" icon="keyboard" role="status">
            {t('trilha.licao.unreadable')}
          </Feedback>
        ) : null}
        {run.feedback?.kind === 'saveFailed' ? (
          <Feedback tone="no" icon="shield" role="alert">
            {t('trilha.licao.saveFailed')}{' '}
            <Button variant="ghost" fit icon="sync" onClick={() => void finish(0)}>
              {t('trilha.licao.saveRetry')}
            </Button>
          </Feedback>
        ) : null}
        <MoveInput onSubmit={onTyped} disabled={!playing} />
        <div className="btns">
          <Button variant="ghost" icon="bulb" disabled={!playing} onClick={() => showHint(expected?.to ?? null)}>
            {t('trilha.licao.hint')}
          </Button>
          <Button
            variant="ghost"
            icon="arrow"
            className="voltar-passo"
            disabled={!playing || run.index === 0}
            onClick={() => {
              stopPreview()
              setRun(freshRun(run.index - 1, run.announcement))
            }}
          >
            {t('trilha.licao.previous')}
          </Button>
          <Button
            variant="ghost"
            icon="undo"
            disabled={!playing}
            onClick={() => {
              stopPreview()
              setRun(freshRun(run.index, run.announcement))
            }}
          >
            {t('trilha.licao.redo')}
          </Button>
        </div>
        <h2 className="sh lesson-steps-title">
          <span>
            <Icon name="list" />
            {t('trilha.licao.steps')}
          </span>
          <span className="mut">{t('trilha.licao.minutes', { minutes: lesson.minutes })}</span>
        </h2>
        <ol className="les2 one lesson-steps">
          {lesson.steps.map((item, index) => {
            const done = index < run.index || (index === run.index && run.phase === 'advancing')
            return (
              <li key={`${item.fen} ${item.expected.join()}`}>
                <ListRow
                  number={index + 1}
                  title={stepTitle(item.instruction)}
                  state={done ? 'done' : index === run.index ? 'current' : 'default'}
                  trailing={null}
                />
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

/** Decide o que a rota da lição mostra: carregando, erro, lição bloqueada ou a lição no passo salvo. */
function LessonGate({ id }: { id: string }) {
  const lesson = useLesson(id)
  const trail = useTrail()
  const status = useStoreStatus()
  const snapshot = useSnapshot()
  // O passo inicial e o bloqueio são lidos uma vez, ao abrir; depois quem manda é a lição em andamento.
  const [entry, setEntry] = useState<{ step: number; lock: LockInfo | null } | null>(null)

  const ready = lesson.state === 'ready' && trail.state === 'ready' && status.ready
  const item = snapshot.lessons.items[id]
  useEffect(() => {
    if (!ready || entry !== null || !lesson.data) return
    setEntry({
      step: resumeStep(lesson.data.steps.length, item?.step ?? 0),
      lock: lockInfo(snapshot.lessons, id),
    })
  }, [ready, entry, lesson.data, item, snapshot.lessons, id])

  if (lesson.state === 'error' && lesson.error?.code === 'not_found') {
    return (
      <PipEmpty
        mood="pensando"
        text={t('trilha.licao.pip.missing')}
        action={{ label: t('trilha.licao.back'), to: '/app/trilha', icon: 'trail' }}
      />
    )
  }
  if (lesson.state === 'error' || trail.state === 'error') {
    return (
      <LoadState
        state="error"
        onRetry={() => {
          lesson.retry()
          trail.retry()
        }}
      />
    )
  }
  if (!lesson.data || !trail.data || entry === null) return <LoadState state="loading" />

  if (entry.lock !== null) {
    // Diz qual lição vem antes (LES-06) e leva à que a pessoa pode fazer agora.
    const required = findLesson(trail.data, entry.lock.requires)?.lesson.title ?? ''
    const goTo = findLesson(trail.data, entry.lock.goTo)
    return (
      <PipEmpty
        mood="pensando"
        text={
          entry.lock.direct || !goTo
            ? t('trilha.licao.pip.locked', { title: required })
            : t('trilha.licao.pip.lockedFar', { title: required, next: goTo.lesson.title })
        }
        action={
          goTo
            ? { label: t('trilha.licao.goTo', { title: goTo.lesson.title }), to: lessonPath(goTo.lesson.id) }
            : { label: t('trilha.licao.back'), to: '/app/trilha', icon: 'trail' }
        }
      />
    )
  }

  return <LessonRun lesson={lesson.data} placed={findLesson(trail.data, id)} startStep={entry.step} />
}

/** A tela da lição (`/app/licao/:id`). */
export function Licao() {
  const { id = '' } = useParams()
  // Outra lição é outra tela: nada do estado da anterior sobra.
  return <LessonGate key={id} id={id} />
}
