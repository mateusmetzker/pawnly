import { describe, expect, it } from 'vitest'
import { headerView } from './header'

describe('cabeçalho do progresso', () => {
  it('AUTH-04 para o convidado diz que o progresso está guardado no aparelho', () => {
    const view = headerView({ session: 'guest', sync: 'disabled', pending: 3, empty: false })
    expect(view.subtitle).toBe('Guardado neste aparelho')
    expect(view.pill).toEqual({ label: 'Convidado', icon: 'user', volt: false })
    expect(view.action).toBeNull()
  })

  it('AUTH-04 para o convidado sem atividade diz "Conta nova"', () => {
    const view = headerView({ session: 'guest', sync: 'disabled', pending: 0, empty: true })
    expect(view.subtitle).toBe('Conta nova')
    expect(view.pill?.label).toBe('Convidado')
  })

  it('PRG-05 com a conta em dia diz "Sincronizado" e mostra a pílula "Em dia"', () => {
    const view = headerView({ session: 'signedIn', sync: 'idle', pending: 0, empty: false })
    expect(view.subtitle).toBe('Sincronizado')
    expect(view.pill).toEqual({ label: 'Em dia', icon: 'check', volt: true })
    expect(view.action).toBeNull()
  })

  it('PRG-05 enquanto as atividades são enviadas diz "Sincronizando"', () => {
    const view = headerView({ session: 'signedIn', sync: 'syncing', pending: 2, empty: false })
    expect(view.subtitle).toBe('Sincronizando')
    expect(view.pill?.label).toBe('Enviando')
    expect(view.pill?.volt).toBe(false)
  })

  it('PRG-06 sem rede, diz quantas atividades esperam para ser enviadas e marca "Pendente"', () => {
    const one = headerView({ session: 'signedIn', sync: 'offline', pending: 1, empty: false })
    expect(one.subtitle).toBe('1 atividade esperando para enviar')
    expect(one.pill).toEqual({ label: 'Pendente', icon: 'wifioff', volt: false })

    const many = headerView({ session: 'signedIn', sync: 'offline', pending: 3, empty: false })
    expect(many.subtitle).toBe('3 atividades esperando para enviar')
  })

  it('PRG-06 atividade ainda não enviada nunca aparece como "Em dia", mesmo com o sync parado', () => {
    for (const sync of ['idle', 'error', 'offline', 'disabled'] as const) {
      const view = headerView({ session: 'signedIn', sync, pending: 2, empty: false })
      expect(view.subtitle, sync).toBe('2 atividades esperando para enviar')
      expect(view.pill?.label, sync).toBe('Pendente')
      expect(view.pill?.volt, sync).toBe(false)
    }
  })

  it('PRG-06 quando o envio falha sem nada pendente, não diz que está sincronizado', () => {
    const view = headerView({ session: 'signedIn', sync: 'error', pending: 0, empty: false })
    expect(view.subtitle).toBe('Sem conexão agora, nada esperando para enviar')
    expect(view.pill?.label).toBe('Pendente')
  })

  it('PRG-06 com a sessão expirada oferece entrar de novo no lugar da pílula', () => {
    const view = headerView({ session: 'expired', sync: 'idle', pending: 4, empty: false })
    expect(view.subtitle).toBe('Sessão expirada')
    expect(view.pill).toBeNull()
    expect(view.action).toEqual({ label: 'Entrar de novo', to: '/app/entrar' })
  })
})
