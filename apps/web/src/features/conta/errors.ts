import { ApiError } from '../../lib/api'
import { hasText, t, tn } from '../../lib/i18n'

/**
 * O texto que a tela mostra para um erro da api, pelo código do contrato
 * (UI-03). O cadastro repetido e o login errado têm sempre a mesma frase, que
 * não diz se o e-mail tem conta (AUTH-02, AUTH-03).
 */
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return t('conta.erro.generic')
  if (error.code === 'too_many_attempts') {
    const seconds = Number(error.details?.retryAfterSec)
    const minutes = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds / 60) : 15
    return tn('conta.erro.too_many_attempts', minutes)
  }
  if (error.code === 'unavailable') return t('conta.erro.network')
  const key = `conta.erro.${error.code}`
  return hasText(key) ? t(key) : t('conta.erro.generic')
}

/** O texto de um erro que voltou do Google pela URL (`?erro=...`), ou `null` se o código não é conhecido. */
export function googleErrorText(code: string | null): string | null {
  if (code === null) return null
  const key = `conta.google.erro.${code}`
  return /^[a-z_]+$/.test(code) && hasText(key) ? t(key) : null
}
