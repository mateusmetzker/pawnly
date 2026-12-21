import { type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { createResourceCache, useResource } from '../../lib/content'
import { loadProviders } from '../../lib/session/account'
import { Feedback } from '../../ui'

/** Um campo de formulário: rótulo em cima, campo em pílula e, se houver, a dica embaixo. */
export function Field({
  label,
  hint,
  ...input
}: { label: ReactNode; hint?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'>) {
  const id = useId()
  const hintId = `${id}-dica`
  return (
    <div className="lbl">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="fld" aria-describedby={hint ? hintId : undefined} {...input} />
      {hint ? <small id={hintId}>{hint}</small> : null}
    </div>
  )
}

/** O recado de erro do formulário, lido na hora pelo leitor de tela. */
export function FormError({ children }: { children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <Feedback tone="no" icon="x" role="alert">
      {children}
    </Feedback>
  )
}

const providersCache = createResourceCache()

/** Diz se o login com o Google está ligado na api (DA-21). Enquanto não se sabe, ou sem rede, é `false`. */
export function useGoogleEnabled(): boolean {
  return useResource(providersCache, 'providers', loadProviders).data?.google === true
}

/** Só para os testes: esquece a resposta guardada de `/v1/auth/providers`. */
export function forgetProviders(): void {
  providersCache.clear()
}

const INTERNAL_PATH = /^\/app(\/[A-Za-z0-9\-._~/?=&%]*)?$/

/** Um caminho de volta só vale se for uma tela do app; qualquer outra coisa vira o início. */
export function safeReturnTo(value: string | null | undefined): string {
  return typeof value === 'string' && INTERNAL_PATH.test(value) && !value.startsWith('/app/conta/retorno')
    ? value
    : '/app'
}
