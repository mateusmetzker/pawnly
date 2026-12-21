import { t } from '../../lib/i18n'
import { useSnapshot } from '../../lib/store'
import { ActionRow } from '../../ui'

/** O cartão "Quebra-cabeça do dia" da tela inicial: abre o próximo quebra-cabeça da fila da pessoa (DA-19). */
export function PuzzleCard() {
  const snapshot = useSnapshot()
  return (
    <ActionRow
      icon="puzzle"
      title={t('quebra-cabecas.home.title')}
      subtitle={t('quebra-cabecas.home.rating', { rating: snapshot.puzzles.rating })}
      to="/app/quebra-cabecas"
    />
  )
}
