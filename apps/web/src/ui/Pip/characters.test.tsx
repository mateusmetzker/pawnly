import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Character, type CharacterPiece } from './characters'

describe('os colegas do Pip', () => {
  it('AB-41 cada colega é a imagem de pelúcia da peça, no quadro do Pip', () => {
    for (const piece of ['n', 'b', 'r', 'q', 'k'] as CharacterPiece[]) {
      const { container, unmount } = render(<Character piece={piece} />)
      expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 -24 120 156')
      const layers = [...container.querySelectorAll('[data-layer]')].map((l) => l.getAttribute('data-layer'))
      expect(layers).toEqual([`colega-${piece}`])
      expect(container.querySelector('path, circle, rect')).toBeNull()
      unmount()
    }
  })
})
