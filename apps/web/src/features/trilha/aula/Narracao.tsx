import { t } from '../../../lib/i18n'
import { updateSettings, useSettings, VOICE_RATES, type VoiceRate } from '../../../lib/settings'
import { Button, Segmented } from '../../../ui'
import type { Aula } from './useAula'

/** A legenda da fala, com os controles e o aviso de que a voz é de IA. */
export function Narracao({ aula: { aula, controlador, estado } }: { aula: Aula }) {
  const { voiceRate } = useSettings()
  if (!aula) return null
  const passo = [...aula.explica, aula.vez]
  // A dica e o elogio já estão no balão do Pip, que é a legenda deles.
  const noBalao = estado.fala === aula.dica || estado.fala === aula.acerto
  return (
    <section className="aula-fala card" aria-label={t('trilha.aula.titulo')}>
      {estado.fala && !noBalao ? (
        <p className="aula-legenda" data-testid="aula-legenda">
          {estado.palavras.map((palavra, i) => (
            <span key={palavra.inicio} className={i < estado.ditas ? 'dita' : undefined}>
              {palavra.texto}{' '}
            </span>
          ))}
        </p>
      ) : null}
      <div className="btns">
        {estado.bloqueado ? (
          <Button
            fit
            icon="play"
            onClick={() => {
              controlador.liberar()
              controlador.dizer(passo)
            }}
          >
            {t('trilha.aula.ouvir')}
          </Button>
        ) : null}
        <Button variant="ghost" fit disabled={!estado.falando} onClick={() => controlador.pausar()}>
          {t(estado.pausado ? 'trilha.aula.continuar' : 'trilha.aula.pausar')}
        </Button>
        <Button variant="ghost" fit onClick={() => controlador.dizer(passo)}>
          {t('trilha.aula.repetir')}
        </Button>
        {aula.porque ? (
          <Button
            variant="ghost"
            fit
            onClick={() => controlador.dizer([aula.porque as NonNullable<typeof aula.porque>])}
          >
            {t('trilha.aula.porque')}
          </Button>
        ) : null}
        <Button variant="ghost" fit disabled={!estado.falando} onClick={() => controlador.pular()}>
          {t('trilha.aula.pular')}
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
  )
}
