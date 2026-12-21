import { createContext, useContext } from 'react'
import type { Registry } from './registry'

/**
 * O registro de features chega às telas por contexto. Uma tela nunca importa
 * `app/registry` direto: ele importa todas as features, e a tela é uma delas.
 */
export const RegistryContext = createContext<Registry | null>(null)

export function useRegistry(): Registry {
  const registry = useContext(RegistryContext)
  if (registry === null) throw new Error('useRegistry: falta o <RegistryContext.Provider> (a raiz <App> põe um)')
  return registry
}
