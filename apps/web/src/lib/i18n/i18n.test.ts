import { describe, expect, it } from 'vitest'
import { allTexts, buildDictionary, createTranslator, hasText, t } from './index'

describe('i18n', () => {
  it('UI-03 junta os arquivos de texto num dicionário só, com objeto aninhado ou chave com ponto', () => {
    const dict = buildDictionary({
      'features/a/i18n/pt-BR.json': { a: { titulo: 'Trilha', sub: { dica: 'Toque na peça' } } },
      'ui/i18n/pt-BR.json': { 'ui.fechar': 'Fechar' },
    })
    expect(dict).toEqual({ 'a.titulo': 'Trilha', 'a.sub.dica': 'Toque na peça', 'ui.fechar': 'Fechar' })
  })

  it('UI-03 recusa a mesma chave em dois arquivos e diz quais são', () => {
    expect(() =>
      buildDictionary({
        'features/a/i18n/pt-BR.json': { titulo: 'Um' },
        'features/b/i18n/pt-BR.json': { titulo: 'Outro' },
      }),
    ).toThrow(/"titulo".*features\/a\/i18n\/pt-BR\.json.*features\/b\/i18n\/pt-BR\.json/)
  })

  it('UI-03 recusa valor que não é texto', () => {
    expect(() => buildDictionary({ 'x.json': { passos: 3 } })).toThrow(/"passos"/)
  })

  it('UI-03 entrega o vocabulário de domínio do core em PT-BR com o prefixo core', () => {
    expect(t('core.piece.n')).toBe('Cavalo')
    expect(t('core.reason.stalemate')).toBe('Afogamento')
    expect(hasText('core.level.8')).toBe(true)
  })

  it('UI-03 troca os parâmetros do texto e deixa o que não foi passado', () => {
    expect(t('core.move.plain', { piece: 'Cavalo', from: 'g1', to: 'f3' })).toBe('Cavalo de g1 para f3')
    expect(t('core.move.plain', { piece: 'Cavalo' })).toBe('Cavalo de {from} para {to}')
  })

  it('UI-03 falha no teste quando a chave não tem texto', () => {
    expect(() => t('nao.existe')).toThrow(/nao\.existe/)
    expect(hasText('nao.existe')).toBe(false)
  })

  it('UI-03 todo texto carregado é uma frase não vazia', () => {
    for (const [key, text] of Object.entries(allTexts())) {
      expect(text.trim(), key).not.toBe('')
    }
  })
})

describe('i18n: plural', () => {
  const { tn: plural } = createTranslator({
    'dias.one': '{count} dia',
    'dias.other': '{count} dias',
    'dias.zero': 'Nenhum dia',
    passo_one: '{count} passo de {total}',
    passo_other: '{count} passos de {total}',
  })

  it('UI-03 escolhe a forma pelo número e preenche {count}', () => {
    expect(plural('dias', 1)).toBe('1 dia')
    expect(plural('dias', 2)).toBe('2 dias')
    expect(plural('dias', 0)).toBe('Nenhum dia')
    expect(plural('passo', 0, { total: 6 })).toBe('0 passos de 6')
    expect(plural('passo', 1, { total: 6 })).toBe('1 passo de 6')
  })

  it('UI-03 falha no teste quando falta a forma do plural', () => {
    expect(() => plural('lances', 2)).toThrow(/lances\.other/)
  })
})
