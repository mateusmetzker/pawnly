import { dailyPuzzle, legalDests, positionFromFen, tryUci, turnOf } from '@pawnly/core'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { t } from '../../lib/i18n'
import { useLesson, useSnapshot } from '../../lib/store'
import { Board, Button, CtaButton, Icon, type MoveAttempt, PipSay, UiLink } from '../../ui'
import { Character, type CharacterPiece } from '../../ui/Pip/characters'
import { ControladorDaAula } from '../trilha/aula/controlador'
import { meiosDoNavegador } from '../trilha/aula/meios'
import { Palco } from '../trilha/aula/Palco'
import { AREAS, COMMANDS, cloneCommand, OPENINGS, PATHS, REVIEWED, TOTALS, VARIATIONS } from './data'
import { CAST, uciOf } from './hero'
import { APP, REPO, useAppPath } from './links'
import { Rich } from './Rich'
import { RepoButton } from './repo'

/** As seções da apresentação, na ordem em que aparecem. */

function Head({ id }: { id: string }) {
  return (
    <header className="head rv">
      <h2 id={`h-${id}`}>
        <Rich text={t(`landing.${id}.title`)} as="em" />
      </h2>
      <p className="lead">{t(`landing.${id}.lead`)}</p>
    </header>
  )
}

interface SectionProps {
  id: string
  className?: string
  theme?: 'dark'
  children: ReactNode
}

function Section({ id, className, theme, children }: SectionProps) {
  return (
    <section id={id} className={className ? `sec ${className}` : 'sec'} data-theme={theme} aria-labelledby={`h-${id}`}>
      <div className="wrap">{children}</div>
    </section>
  )
}

/** O que é, em quatro promessas que o repositório sustenta. */
export function What() {
  return (
    <Section id="oque" className="band">
      <Head id="oque" />
      <ul className="promises rv">
        {(['free', 'quiet', 'guest', 'open'] as const).map((key) => (
          <li key={key}>
            <b>{t(`landing.oque.${key}.title`)}</b>
            <span>{t(`landing.oque.${key}.text`)}</span>
          </li>
        ))}
      </ul>
    </Section>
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
    <div className="caula">
      <h3>{t('landing.demo.aula')}</h3>
      <p className="aula-legenda">
        {estado.fala
          ? estado.palavras.map((palavra, i) => (
              <span key={palavra.inicio} className={i < estado.ditas ? 'dita' : undefined}>
                {palavra.texto}{' '}
              </span>
            ))
          : step.instruction}
      </p>
      <Board
        inset
        fen={opened.pos.fen}
        label={t('landing.clube.aula.board')}
        overlay={step.aula ? <Palco estado={estado} fen={opened.pos.fen} orientacao="white" /> : null}
      />
      {falas.length > 0 ? (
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
      ) : null}
    </div>
  )
}

/** O lance do dia na própria página: o mesmo mate em 1 que está no app hoje. */
function DailyMove() {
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
    <div className="cdaily">
      <h3>{t('landing.demo.daily')}</h3>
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
      <div className="btns">
        <Button to={appPath(APP.daily)} variant="ghost" arrow fit>
          {t('landing.demo.dailyCta')}
        </Button>
      </div>
    </div>
  )
}

export function Demo() {
  return (
    <Section id="demo">
      <Head id="demo" />
      <div className="duo rv">
        <DailyMove />
        <LessonVoice />
      </div>
    </Section>
  )
}

const FEATURES = [
  { id: 'lessons', count: TOTALS.lessons, to: APP.trail },
  { id: 'openings', count: TOTALS.openings, to: APP.openings },
  { id: 'puzzles', count: TOTALS.puzzles, to: APP.puzzles },
  { id: 'play', count: TOTALS.levels, to: APP.play },
  { id: 'progress', count: TOTALS.phases, to: APP.progress },
  { id: 'devices', count: null, to: APP.install },
] as const

/** O que já existe, numa planilha de lances. */
export function Exists() {
  const appPath = useAppPath()
  return (
    <Section id="tem">
      <Head id="tem" />
      <ol className="sheet">
        {FEATURES.map((item) => (
          <li key={item.id} className="rv">
            <div>
              <h3>{t(`landing.tem.${item.id}.title`)}</h3>
              <p>{t(`landing.tem.${item.id}.text`, { variations: VARIATIONS })}</p>
              <UiLink className="irpara" to={appPath(item.to)}>
                {t(`landing.tem.${item.id}.cta`)}
                <Icon name="arrow" />
              </UiLink>
            </div>
            <p className="tally">
              <b>{item.count ?? t('landing.tem.devices.mark')}</b>
              <span>{t(`landing.tem.${item.id}.unit`)}</span>
            </p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Tasks({ group, ids }: { group: string; ids: readonly string[] }) {
  return (
    <ul className="tasks">
      {ids.map((id) => (
        <li key={id}>{t(`landing.ajudar.${group}.${id}`)}</li>
      ))}
    </ul>
  )
}

function Role({ id, piece, children }: { id: string; piece: CharacterPiece; children: ReactNode }) {
  return (
    <article className="role rv">
      <figure>
        <Character piece={piece} />
        <figcaption>
          <b>{t(`clube.cast.${piece}.name`)}</b>
          {t(`clube.cast.${piece}.line`)}
        </figcaption>
      </figure>
      <div>
        <h3>{t(`landing.ajudar.${id}.title`)}</h3>
        <p>{t(`landing.ajudar.${id}.text`)}</p>
        {children}
      </div>
    </article>
  )
}

/** As três cadeiras vazias do clube: quem joga, quem programa e quem traduz. */
export function Help() {
  return (
    <Section id="ajudar" className="night" theme="dark">
      <Head id="ajudar" />
      <Role id="chess" piece="b">
        <Tasks group="chess" ids={['one', 'two', 'three']} />
        <p className="paths">
          <code>{PATHS.openings}</code>
          <code>{PATHS.lessons}</code>
        </p>
        <CtaButton to="#revisao" arrow>
          {t('landing.ajudar.chess.cta')}
        </CtaButton>
      </Role>
      <Role id="dev" piece="r">
        <dl className="areas">
          {AREAS.map((area) => (
            <div key={area.id}>
              <dt>
                <code>{area.path}</code>
              </dt>
              <dd>{t(`landing.ajudar.dev.areas.${area.id}`)}</dd>
            </div>
          ))}
        </dl>
        <CtaButton to="#rodar" arrow>
          {t('landing.ajudar.dev.cta')}
        </CtaButton>
      </Role>
      <Role id="i18n" piece="q">
        <Tasks group="i18n" ids={['one', 'two']} />
        <p className="paths">
          <code>{PATHS.texts}</code>
          <code>{PATHS.loader}</code>
        </p>
      </Role>
      <p className="also rv">{t('landing.ajudar.also')}</p>
      <div className="btns">
        <RepoButton path="/issues" label={t('landing.repo.issues')} />
      </div>
    </Section>
  )
}

/** A folha de revisão: uma casa por variação; as vazias esperam um enxadrista. */
export function Review() {
  return (
    <Section id="revisao">
      <Head id="revisao" />
      <p className="score rv">
        <b>{t('landing.revisao.count', { done: REVIEWED, total: VARIATIONS })}</b>
        <span>{t('landing.revisao.countLabel', { lessons: TOTALS.lessons })}</span>
      </p>
      <ol className="folha rv">
        {OPENINGS.map((opening) => (
          <li key={opening.id}>
            <span className="name">{t(`landing.revisao.names.${opening.id}`)}</span>
            <span
              className="casas"
              role="img"
              aria-label={t('landing.revisao.row', { done: opening.reviewed, total: opening.variations })}
            >
              {Array.from({ length: opening.variations }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: UI-03 - casas iguais, em número fixo
                <i key={index} className={index < opening.reviewed ? 'foi' : undefined} />
              ))}
            </span>
          </li>
        ))}
      </ol>
      <p className="note rv">{t('landing.revisao.how')}</p>
    </Section>
  )
}

function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // Sem área de transferência (página sem HTTPS): o comando continua selecionável.
    }
  }
  return (
    <button type="button" className="copy" onClick={copy}>
      {t(copied ? 'landing.rodar.copied' : 'landing.rodar.copy')}
    </button>
  )
}

export function Run() {
  const clone = cloneCommand(REPO.url, t('landing.rodar.placeholder'))
  const steps = [{ id: 'clone', command: clone }, ...COMMANDS]
  return (
    <Section id="rodar" className="band">
      <Head id="rodar" />
      <ol className="term rv" data-theme="dark">
        {steps.map((step) => (
          <li key={step.id}>
            <p>{t(`landing.rodar.steps.${step.id}`)}</p>
            <pre>
              <code>{step.command}</code>
            </pre>
            <Copy text={step.command} />
          </li>
        ))}
      </ol>
      <p className="note rv">{t('landing.rodar.voice')}</p>
      <ul className="rules rv">
        {(['id', 'texts', 'commits', 'third'] as const).map((key) => (
          <li key={key}>
            <Icon name="check" />
            {t(`landing.rodar.rules.${key}`)}
          </li>
        ))}
      </ul>
      <div className="btns">
        <RepoButton label={t('landing.repo.open')} />
      </div>
    </Section>
  )
}

export function Roadmap() {
  return (
    <Section id="roadmap">
      <Head id="roadmap" />
      <ol className="sheet road">
        {(['review', 'i18n', 'analysis'] as const).map((key) => (
          <li key={key} className="rv">
            <div>
              <h3>{t(`landing.roadmap.${key}.title`)}</h3>
              <p>{t(`landing.roadmap.${key}.text`)}</p>
            </div>
            <span className="open">{t('landing.roadmap.open')}</span>
          </li>
        ))}
      </ol>
      <p className="note rv">{t('landing.roadmap.not')}</p>
    </Section>
  )
}

export function License() {
  return (
    <Section id="licenca" className="band">
      <Head id="licenca" />
      <dl className="cabertos rv">
        {(['code', 'content', 'pieces'] as const).map((key) => (
          <div key={key}>
            <dt>{t(`landing.clube.codigo.${key}.what`)}</dt>
            <dd>{t(`landing.clube.codigo.${key}.license`)}</dd>
          </div>
        ))}
      </dl>
      <div className="btns">
        <Button to="/licencas" variant="ghost" icon="scale" fit>
          {t('landing.clube.codigo.cta')}
        </Button>
      </div>
    </Section>
  )
}

/** O fim: o elenco no caderno e a figurinha vazia, a de quem está lendo. */
export function Join() {
  return (
    <Section id="comecar" className="join">
      <ul className="album rv">
        {CAST.map((piece) => (
          <li key={piece}>
            <Character piece={piece} />
          </li>
        ))}
        <li className="vaga">
          <b aria-hidden="true">?</b>
          <span>{t('landing.comecar.you')}</span>
        </li>
      </ul>
      <Head id="comecar" />
      <div className="btns">
        <CtaButton to="#ajudar" arrow>
          {t('landing.hero.contribute')}
        </CtaButton>
        <CtaButton to={APP.trail} variant="ghost">
          {t('landing.comecar.lesson')}
        </CtaButton>
      </div>
    </Section>
  )
}
