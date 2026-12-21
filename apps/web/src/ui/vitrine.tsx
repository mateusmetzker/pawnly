// Vitrine do kit: as telas do protótipo montadas só com `src/ui` e `src/styles`, para conferir com
// os olhos. Não entra no build do app. Os textos de exemplo ficam em `vitrine.demo.json`.
import '../styles/index.css'
import { type ReactNode, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ActionRow,
  Board,
  Button,
  Card,
  CtaButton,
  Feedback,
  ICON_NAMES,
  Icon,
  IconButton,
  type IconName,
  IconSquare,
  isIconName,
  LinkProvider,
  ListRow,
  type ListRowState,
  LoadState,
  Mark,
  MoveInput,
  NeedsNetwork,
  OfflineNotice,
  PageHeader,
  PIP_MOODS,
  Pill,
  PipCelebration,
  PipEmpty,
  PipSay,
  PipVisibilityContext,
  ProgressBar,
  Segmented,
  type ShellItem,
  ShellLayout,
  Switch,
  Tag,
  type UiLinkProps,
} from './index'
import demo from './vitrine.demo.json'

type Screen = 'inicio' | 'licao' | 'vazio' | 'kit'
type Theme = 'system' | 'light' | 'dark'

const params = new URLSearchParams(location.search)
const SCREENS: readonly Screen[] = ['inicio', 'licao', 'vazio', 'kit']
const screen: Screen = SCREENS.find((name) => name === params.get('tela')) ?? 'inicio'
const firstTheme: Theme = params.get('tema') === 'dark' ? 'dark' : params.get('tema') === 'light' ? 'light' : 'system'

const PATHS: Record<Screen, string> = {
  inicio: '/app',
  licao: '/app/licao/o-cavalo',
  vazio: '/app/progresso',
  kit: '/app/quebra-cabecas',
}

const ROUTES: Record<string, Screen> = {
  '/app': 'inicio',
  '/app/trilha': 'licao',
  '/app/licao/o-cavalo': 'licao',
  '/app/treinar': 'kit',
  '/app/quebra-cabecas': 'kit',
  '/app/aberturas': 'kit',
  '/app/jogar': 'kit',
  '/app/progresso': 'vazio',
}

const ITEMS: ShellItem[] = [
  { to: '/app', label: demo.nav.inicio, icon: 'home', tab: true },
  { to: '/app/trilha', label: demo.nav.trilha, icon: 'trail', tab: true, match: ['/app/licao'] },
  {
    to: '/app/treinar',
    label: demo.nav.treinar,
    icon: 'target',
    tab: true,
    side: false,
    match: ['/app/quebra-cabecas', '/app/aberturas', '/app/jogar'],
  },
  { to: '/app/quebra-cabecas', label: demo.nav.quebra, icon: 'puzzle' },
  { to: '/app/aberturas', label: demo.nav.aberturas, icon: 'book' },
  { to: '/app/jogar', label: demo.nav.jogar, icon: 'knight' },
  { to: '/app/progresso', label: demo.nav.progresso, icon: 'chart', tab: true },
]

function applyTheme(theme: Theme): void {
  if (theme === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', theme)
}

/** Na vitrine as rotas do app viram `?tela=`, para a casca navegar entre as telas de exemplo. */
function VitrineLink({ to, children, ...rest }: UiLinkProps) {
  const theme = document.documentElement.getAttribute('data-theme')
  const href = `?tela=${ROUTES[to] ?? 'inicio'}${theme === null ? '' : `&tema=${theme}`}`
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  )
}

function iconOf(name: string): IconName {
  return isIconName(name) ? name : 'pawn'
}

function stateOf(name: string): ListRowState {
  return name === 'done' || name === 'current' || name === 'locked' ? name : 'default'
}

/** Uma chave por dia: as letras da semana se repetem (S, T, Q, Q, S, S, D). */
const WEEK_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'] as const

function Week({ done }: { done: number }) {
  return (
    <div className="week">
      {WEEK_KEYS.map((key, index) => (
        <span key={key}>
          {demo.inicio.semana[index]}
          <i className={index < done ? 'on' : index === 6 ? 'today' : undefined}>
            {index < done ? <Icon name="check" /> : null}
          </i>
        </span>
      ))}
    </div>
  )
}

function Streak({ pill }: { pill?: boolean }) {
  return (
    <Card night>
      <div className="row sp">
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <div className="big">{demo.inicio.numero}</div>
            <small>{demo.inicio.dias}</small>
          </div>
        </div>
        {pill ? <Pill volt>{demo.inicio.meta}</Pill> : null}
      </div>
      <Week done={6} />
    </Card>
  )
}

function Shortcuts() {
  return (
    <>
      <ActionRow icon="puzzle" title={demo.inicio.quebra} subtitle={demo.inicio.quebraSub} to="/app/quebra-cabecas" />
      <ActionRow icon="book" title={demo.inicio.abertura} subtitle={demo.inicio.aberturaSub} to="/app/aberturas" />
      <ActionRow icon="knight" title={demo.inicio.jogar} subtitle={demo.inicio.jogarSub} to="/app/jogar" />
    </>
  )
}

function Home({ wide }: { wide: boolean }) {
  const lesson = (
    <ActionRow
      icon="knight"
      primary
      title={demo.inicio.licao}
      subtitle={demo.inicio.licaoSub}
      to="/app/licao/o-cavalo"
    />
  )
  if (!wide) {
    return (
      <>
        <PageHeader
          lead={
            <span className="amk">
              <Mark />
            </span>
          }
          title={demo.inicio.titulo}
          subtitle={demo.inicio.data}
          trailing={<div className="av">{demo.lado.inicial}</div>}
        />
        <PipSay mood="feliz">{demo.inicio.pip}</PipSay>
        <Streak pill />
        {lesson}
        <Shortcuts />
        <Card>
          <div className="row sp">
            <h2>
              <Icon name="trail" />
              {demo.inicio.trilha}
            </h2>
            <span className="mut">{demo.inicio.trilhaSub}</span>
          </div>
          <ProgressBar className="vitrine-gap" value={6} max={12} label={demo.inicio.trilha} />
        </Card>
      </>
    )
  }
  return (
    <>
      <PageHeader
        title={demo.inicio.titulo}
        subtitle={demo.inicio.data}
        trailing={
          <Pill volt icon="check">
            {demo.inicio.meta}
          </Pill>
        }
      />
      <PipSay mood="feliz">{demo.inicio.pip}</PipSay>
      <div className="cols2">
        <div className="panel">
          {lesson}
          <div className="sh">
            <span>
              <Icon name="trail" />
              {demo.inicio.trilha}
            </span>
            <span className="mut">{demo.inicio.trilhaTotal}</span>
          </div>
          <ProgressBar value={6} max={36} label={demo.inicio.trilha} />
          <div className="lvlh">
            <span>
              <Icon name="level" />
              {demo.inicio.nivel}
            </span>
            <span className="mut">{demo.inicio.nivelSub}</span>
          </div>
          <div className="les2">
            {demo.inicio.licoes.map((item) => (
              <ListRow
                key={item.title}
                icon={iconOf(item.icon)}
                state={stateOf(item.state)}
                title={item.title}
                subtitle={item.sub}
                subtitleIcon={item.state === 'locked' ? undefined : 'clock'}
                to={item.state === 'locked' ? undefined : '/app/licao/o-cavalo'}
                onClick={item.state === 'locked' ? () => {} : undefined}
              />
            ))}
          </div>
          <div className="lvlh">
            <span>
              <Icon name="level" />
              {demo.inicio.bloqueado}
            </span>
            <span className="mut">{demo.inicio.bloqueadoSub}</span>
          </div>
        </div>
        <aside className="panel">
          <Streak />
          <Shortcuts />
        </aside>
      </div>
    </>
  )
}

const LESSON_START = '8/8/8/4p3/8/8/8/6N1 w - - 0 1'
const LESSON_DONE = '8/8/8/4p3/8/5N2/8/8 b - - 1 1'
const LESSON_DESTS = { g1: ['e2', 'f3', 'h3'] }

function Lesson({ wide }: { wide: boolean }) {
  const [done, setDone] = useState(false)
  const [feedback, setFeedback] = useState<'ok' | 'no' | null>(null)
  const [hint, setHint] = useState(false)
  const step = done ? 3 : 2

  const play = (from: string, to: string): boolean => {
    if (!done && from === 'g1' && to === 'f3') {
      setDone(true)
      setFeedback('ok')
      setHint(false)
      return true
    }
    setFeedback('no')
    return false
  }

  const typed = (text: string): boolean => {
    const move = text.toLowerCase().replace(/[-\s]/g, '')
    return ['cf3', 'nf3', 'g1f3'].includes(move) ? play('g1', 'f3') : play('', '')
  }

  return (
    <div className="split">
      <Board
        fen={done ? LESSON_DONE : LESSON_START}
        movable={!done}
        dests={LESSON_DESTS}
        lastMove={done ? 'g1f3' : null}
        target={hint ? 'f3' : null}
        label={demo.licao.tabuleiro}
        announcement={done ? demo.licao.anuncio : undefined}
        onMoveAttempt={({ from, to }) => play(from, to)}
        onIllegalAttempt={() => setFeedback('no')}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          lead={<IconSquare icon="knight" variant="ink" />}
          title={demo.licao.titulo}
          subtitle={demo.licao.passo.replace('{n}', String(step))}
          trailing={
            wide ? (
              <Pill icon="cap">{demo.licao.selo}</Pill>
            ) : (
              <IconButton icon="x" label={demo.licao.fechar} to="/app/trilha" />
            )
          }
        />
        <ProgressBar className="pre" value={step} max={6} label={demo.licao.titulo} />
        <Card>
          <b>{demo.licao.forte}</b> {demo.licao.instrucao}
        </Card>
        {feedback === 'ok' ? (
          <PipSay mood="feliz" tone="ok">
            {demo.licao.certo}
          </PipSay>
        ) : null}
        {feedback === 'no' ? <PipSay mood="pensando">{demo.licao.errado}</PipSay> : null}
        <MoveInput onSubmit={typed} disabled={done} />
        <div className="btns">
          <Button
            variant="ghost"
            icon="bulb"
            onClick={() => {
              setHint(true)
              setFeedback('no')
            }}
          >
            {demo.licao.dica}
          </Button>
          <Button
            variant="ghost"
            icon="undo"
            onClick={() => {
              setDone(false)
              setFeedback(null)
              setHint(false)
            }}
          >
            {demo.licao.refazer}
          </Button>
        </div>
        <div className="sh">
          <span>
            <Icon name="list" />
            {demo.licao.nesta}
          </span>
          <span className="mut">{demo.licao.minutos}</span>
        </div>
        <div className="les2 one">
          {demo.licao.passos.map((item, index) => (
            <ListRow
              key={item.title}
              number={index + 1}
              state={index + 1 < step ? 'done' : index + 1 === step ? 'current' : 'default'}
              trailing={null}
              title={item.title}
              subtitle={item.sub}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function Empty({ wide }: { wide: boolean }) {
  return (
    <>
      <PageHeader
        lead={
          wide ? undefined : (
            <span className="amk">
              <Mark />
            </span>
          )
        }
        title={demo.vazio.titulo}
        subtitle={demo.vazio.sub}
        trailing={<Pill icon="user">{demo.vazio.selo}</Pill>}
      />
      {wide ? null : (
        <Card night>
          <div className="row">
            <span className="flm">
              <Icon name="flame" />
            </span>
            <div>
              <div className="big">{demo.vazio.zero}</div>
              <small>{demo.vazio.dias}</small>
            </div>
          </div>
          <Week done={0} />
        </Card>
      )}
      <PipEmpty
        big={wide}
        mood="piscando"
        text={demo.vazio.frase}
        action={{ label: demo.vazio.acao, to: '/app/licao/o-cavalo' }}
      />
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card as="section">
      <h2>{title}</h2>
      <div className="vitrine-stack">{children}</div>
    </Card>
  )
}

function Kit({ theme, onTheme }: { theme: Theme; onTheme: (theme: Theme) => void }) {
  const [showPip, setShowPip] = useState(true)
  return (
    <PipVisibilityContext.Provider value={showPip}>
      <PageHeader lead={<IconSquare icon="spark" variant="ink" />} title={demo.kit.titulo} subtitle={demo.kit.sub} />
      <div className="g3">
        <Section title={demo.kit.botoes}>
          <div className="vitrine-row">
            <CtaButton arrow>{demo.kit.comecar}</CtaButton>
            <CtaButton variant="ghost" icon="play">
              {demo.kit.telas}
            </CtaButton>
            <CtaButton small arrow>
              {demo.kit.pequeno}
            </CtaButton>
          </div>
          <Card night>
            <CtaButton variant="volt" arrow>
              {demo.kit.primeira}
            </CtaButton>
          </Card>
          <div className="btns">
            <Button arrow>{demo.kit.proximo}</Button>
            <Button variant="ghost" icon="bulb">
              {demo.kit.dica}
            </Button>
          </div>
          <div className="btns">
            <Button variant="ghost" icon="bulb">
              {demo.kit.dica}
            </Button>
            <Button variant="ghost" icon="undo">
              {demo.kit.voltar}
            </Button>
            <Button variant="ghost" icon="flag" disabled>
              {demo.kit.desistir}
            </Button>
          </div>
        </Section>
        <Section title={demo.kit.etiquetas}>
          <Tag>{demo.kit.tag}</Tag>
          <div className="vitrine-row">
            <Pill icon="shuffle">{demo.kit.pilula}</Pill>
            <Pill volt icon="check">
              {demo.kit.pilulaVolt}
            </Pill>
          </div>
          <div className="chip">
            <IconSquare icon="check" />
            <span>
              <b>{demo.kit.chipForte}</b>
              {demo.kit.chip}
            </span>
          </div>
          <ProgressBar value={17} label={demo.kit.progresso} />
          <ProgressBar value={50} label={demo.kit.progresso} />
        </Section>
        <Section title={demo.kit.controles}>
          <Switch checked={showPip} onChange={setShowPip} label={demo.kit.mostrarPip} hint={demo.kit.mostrarPipSub} />
          <Segmented
            label={demo.kit.tema}
            value={theme}
            onChange={onTheme}
            options={[
              { value: 'system', label: demo.kit.sistema },
              { value: 'light', label: demo.kit.claro, icon: 'sun' },
              { value: 'dark', label: demo.kit.escuro, icon: 'moon' },
            ]}
          />
          <Feedback tone="info" icon="target">
            {demo.kit.info}
          </Feedback>
          <Feedback tone="ok" icon="check">
            {demo.kit.ok}
          </Feedback>
          <Feedback tone="no" icon="flag">
            {demo.kit.no}
          </Feedback>
        </Section>
        <Card as="section" className="s3">
          <h2>{demo.kit.pip}</h2>
          <div className="vitrine-pips">
            {PIP_MOODS.map((mood) => (
              <PipSay key={mood} mood={mood} size="lg" tone={mood === 'feliz' || mood === 'vitoria' ? 'ok' : 'plain'}>
                {demo.kit.humores[mood]}
              </PipSay>
            ))}
          </div>
          <Card night className="vitrine-gap">
            <PipSay mood="sono" tone="night">
              {demo.kit.noturno}
            </PipSay>
          </Card>
        </Card>
        <Section title={demo.kit.estados}>
          <OfflineNotice online={false} />
          <LoadState state="loading" />
          <NeedsNetwork online={false}>
            <Button icon="download">{demo.kit.baixar}</Button>
          </NeedsNetwork>
        </Section>
        <Card as="section">
          <LoadState state="error" onRetry={() => {}} />
        </Card>
        <PipCelebration celebration={{ kind: 'level_up' }} onClose={() => {}} />
        <Card as="section" className="s3">
          <h2>{demo.kit.tabuleiros}</h2>
          <div className="vitrine-boards">
            <Board
              inset
              fen="r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"
              orientation="black"
              lastMove="f8c5"
              arrow="c4f7"
              label={demo.kit.pretas}
            />
            <Board
              inset
              fen="4k3/6P1/8/8/8/8/8/4K3 w - - 0 1"
              movable
              dests={{ g7: ['g8'], e1: ['d1', 'd2', 'e2', 'f1', 'f2'] }}
              highlights={['g7']}
              target="g8"
              label={demo.kit.promocao}
              onMoveAttempt={() => {}}
            />
          </div>
        </Card>
        <Card as="section" className="s3">
          <h2>{demo.kit.icones}</h2>
          <div className="vitrine-icons">
            {ICON_NAMES.map((name) => (
              <IconSquare key={name} icon={name} variant={name.length % 3 === 0 ? 'ink' : 'glass'} />
            ))}
          </div>
        </Card>
      </div>
    </PipVisibilityContext.Provider>
  )
}

function Vitrine() {
  const [theme, setTheme] = useState<Theme>(firstTheme)
  const wide = window.matchMedia('(min-width: 1024px)').matches

  const changeTheme = (next: Theme) => {
    applyTheme(next)
    setTheme(next)
  }

  const sideFooter = (
    <>
      <Card night className="sfoot">
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <b>{demo.lado.dias}</b>
            <br />
            <small>{demo.lado.meta}</small>
          </div>
        </div>
      </Card>
      <div className="row suser">
        <span className="av">{demo.lado.inicial}</span>
        <span>
          <b>{demo.lado.conta}</b>
          <br />
          <small className="mut">{demo.lado.nivel}</small>
        </span>
      </div>
    </>
  )

  return (
    <LinkProvider component={VitrineLink}>
      <ShellLayout items={ITEMS} currentPath={PATHS[screen]} immersive={screen === 'licao'} sideFooter={sideFooter}>
        {screen === 'inicio' ? <Home wide={wide} /> : null}
        {screen === 'licao' ? <Lesson wide={wide} /> : null}
        {screen === 'vazio' ? <Empty wide={wide} /> : null}
        {screen === 'kit' ? <Kit theme={theme} onTheme={changeTheme} /> : null}
      </ShellLayout>
    </LinkProvider>
  )
}

applyTheme(firstTheme)

// Estilo só da vitrine: espaços entre os exemplos. O app não usa estas classes.
const sheet = new CSSStyleSheet()
sheet.replaceSync(
  '.vitrine-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:.8em;margin-top:.8em}.vitrine-row{display:flex;flex-wrap:wrap;gap:.6em;align-items:center}' +
    '.vitrine-gap{margin-top:.6em}.vitrine-pips{display:grid;gap:.9em;margin-top:.8em;grid-template-columns:repeat(auto-fit,minmax(17em,1fr))}' +
    '.vitrine-boards{display:grid;gap:1.2em;margin-top:.8em;grid-template-columns:repeat(auto-fit,minmax(15em,1fr))}' +
    '.vitrine-icons{display:flex;flex-wrap:wrap;gap:.5em;margin-top:.8em}',
)
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]

const host = document.getElementById('vitrine')
if (host !== null) {
  createRoot(host).render(
    <StrictMode>
      <Vitrine />
    </StrictMode>,
  )
}
