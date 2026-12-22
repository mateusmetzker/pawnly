import '../trilha/aula/aula.css'
import {
  describeMove,
  montarAulaDeAbertura,
  type Opening,
  type OpeningVariation,
  type PassoDaAula,
  sanPtBr,
  startTraining,
} from '@pawnly/core'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { t } from '../../lib/i18n'
import { updateSettings, useSettings, VOICE_RATES, type VoiceRate } from '../../lib/settings'
import { Board, Button, Card, IconSquare, ListRow, LoadState, PageHeader, PipSay, Segmented } from '../../ui'
import { ControladorDaAula, type EstadoDaAula, SEM_DESENHO } from '../trilha/aula/controlador'
import { guardarParaSemRede, meiosDoNavegador } from '../trilha/aula/meios'
import { Palco } from '../trilha/aula/Palco'

/** O tabuleiro da aula mostra o passo; o Pip fica onde o passo manda e a seta é a do lance. */
function noPalco(estado: EstadoDaAula, passo: PassoDaAula): EstadoDaAula {
  return {
    ...estado,
    desenho: { ...SEM_DESENHO, setas: passo.seta ? [passo.seta] : [] },
    pip: passo.pip,
    aponta: null,
    humor: null,
  }
}

interface AulaProps {
  opening: Opening
  variation: OpeningVariation
  /** "Pular para o treino" e "Treinar esta variação": o treino desta mesma variação. */
  onTrain: () => void
  /** "Escolher a variação": a aula da escolhida. */
  onLesson: (variation: OpeningVariation) => void
}

/** A aula antes do treino: o Pip joga a linha falando e depois diz as ideias-chave. */
export function Aula({ opening, variation, onTrain, onLesson }: AulaProps) {
  const passos = useMemo(() => montarAulaDeAbertura(variation, opening.color), [variation, opening.color])
  const moves = useMemo(() => startTraining(opening.color, variation)?.moves ?? [], [opening.color, variation])
  const [controlador] = useState(() => new ControladorDaAula(meiosDoNavegador))
  const estado = useSyncExternalStore(controlador.assinar, controlador.ler)
  const [indice, setIndice] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const { voiceRate } = useSettings()

  useEffect(() => controlador.velocidade(voiceRate), [controlador, voiceRate])
  useEffect(() => {
    if (!passos) return
    setIndice(0)
    controlador.dizer(passos.map((p) => p.fala))
    guardarParaSemRede(passos.map((p) => p.fala.voz))
    return () => controlador.calar()
  }, [controlador, passos])
  // A fila anda sozinha: o passo na tela é o da fala que está sendo dita.
  useEffect(() => {
    const atual = passos?.findIndex((p) => p.fala === estado.fala) ?? -1
    if (atual >= 0) setIndice(atual)
  }, [estado.fala, passos])

  const passo = passos?.[indice]
  if (!passos || !passo) return <LoadState state="error" />

  /** Vai a um passo e segue dali. */
  const irPara = (destino: number) => {
    setIndice(destino)
    controlador.dizer(passos.slice(destino).map((p) => p.fala))
  }
  const terminou = passo.tipo === 'ideia'
  const parada = !estado.falando && !estado.pausado && indice === passos.length - 1
  const lance = passo.lances > 0 ? moves[passo.lances - 1] : undefined
  const no = passo.lances > 0 ? variation.line[passo.lances - 1] : undefined
  const titulo =
    passo.tipo === 'ideia'
      ? t('aberturas.aula.ideia')
      : no
        ? t((passo.lances - 1) % 2 === 0 ? 'aberturas.treino.move.white' : 'aberturas.treino.move.black', {
            number: Math.floor((passo.lances - 1) / 2) + 1,
            san: sanPtBr(no.san),
          })
        : t('aberturas.aula.abre')

  return (
    <div className="split opening">
      <Board
        fen={passo.fen}
        orientation={opening.color}
        movable={false}
        lastMove={passo.ultimo}
        label={t('aberturas.treino.board', { name: opening.name, variation: variation.name })}
        announcement={passo.tipo === 'lance' && lance ? describeMove(lance) : ''}
        overlay={<Palco estado={noPalco(estado, passo)} fen={passo.fen} orientacao={opening.color} />}
      />
      <div className="panel">
        <PageHeader
          className="pre"
          title={opening.name}
          subtitle={t(`aberturas.color.${opening.color}`)}
          lead={<IconSquare icon="book" variant="ink" />}
        />
        <PipSay className="pre" mood="feliz">
          {t('aberturas.aula.pip', { name: variation.name })}
        </PipSay>
        <div className="sh opn-status">
          <span data-testid="aula-variacao">{t('aberturas.treino.variation', { name: variation.name })}</span>
          <span className="mut" data-testid="aula-passo">
            {titulo}
          </span>
        </div>
        <div className="btns">
          {terminou ? (
            <Button arrow onClick={onTrain}>
              {t('aberturas.aula.treinar')}
            </Button>
          ) : null}
          <Button variant="ghost" icon="arrow" onClick={onTrain}>
            {t('aberturas.aula.pular')}
          </Button>
          <Button variant="ghost" icon="list" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            {t('aberturas.treino.choose')}
          </Button>
        </div>
        <section className="aula-fala card" aria-label={t('trilha.aula.titulo')}>
          <p className="aula-legenda" data-testid="aula-legenda">
            {estado.fala === passo.fala
              ? estado.palavras.map((palavra, i) => (
                  <span key={palavra.inicio} className={i < estado.ditas ? 'dita' : undefined}>
                    {palavra.texto}{' '}
                  </span>
                ))
              : passo.fala.texto}
          </p>
          <div className="btns">
            {estado.bloqueado ? (
              <Button
                fit
                icon="play"
                onClick={() => {
                  controlador.liberar()
                  irPara(indice)
                }}
              >
                {t('trilha.aula.ouvir')}
              </Button>
            ) : null}
            <Button variant="ghost" fit disabled={parada} onClick={() => controlador.pausar()}>
              {t(estado.pausado ? 'trilha.aula.continuar' : 'trilha.aula.pausar')}
            </Button>
            <Button variant="ghost" fit onClick={() => irPara(indice)}>
              {t('aberturas.aula.repetir')}
            </Button>
            <Button variant="ghost" fit disabled={indice === 0} onClick={() => irPara(indice - 1)}>
              {t('aberturas.aula.voltar')}
            </Button>
            <Button variant="ghost" fit disabled={indice === passos.length - 1} onClick={() => irPara(indice + 1)}>
              {t('aberturas.aula.avancar')}
            </Button>
            <Button variant="ghost" fit aria-pressed={estado.mudo} onClick={() => controlador.alternarMudo()}>
              {t(estado.mudo ? 'trilha.aula.comSom' : 'trilha.aula.mudo')}
            </Button>
          </div>
          <Segmented
            options={VOICE_RATES.map((rate) => ({ value: String(rate), label: t(`trilha.aula.ritmo.${rate * 100}`) }))}
            value={String(voiceRate)}
            onChange={(value) => updateSettings({ voiceRate: Number(value) as VoiceRate })}
            label={t('trilha.aula.velocidade')}
          />
          {estado.modo === 'legenda' ? null : (
            <small className="aula-voz">
              {t(estado.modo === 'audio' ? 'trilha.aula.vozIa' : 'trilha.aula.vozAparelho')}
            </small>
          )}
        </section>

        {choosing ? (
          <Card>
            <div className="les2 one">
              {opening.variations.map((other, index) => (
                <ListRow
                  key={other.id}
                  number={index + 1}
                  title={other.name}
                  subtitle={other.tip}
                  state={other.id === variation.id ? 'current' : 'default'}
                  trailing={null}
                  onClick={() => {
                    setChoosing(false)
                    onLesson(other)
                  }}
                />
              ))}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
