import { describe, it, expect } from 'vitest'
import { countImportant } from '../../src/notes.js'

describe('счёт важных (критерии приёмки)', () => {
  it('[AC-2] для пустого массива возвращает 0', () => {
    expect(countImportant([])).toBe(0)
  })

  it('[AC-3] из трёх заметок две важные — возвращает 2', () => {
    const input = [{ id: 1, important: true }, { id: 2, important: false }, { id: 3, important: true }]
    const snapshot = structuredClone(input)
    expect(countImportant(input)).toBe(2)
    expect(input).toEqual(snapshot)
  })

  it('важной считается только important === true; null/undefined пропускаются', () => {
    expect(countImportant([{ id: 1, important: 'true' }, null, undefined, { id: 2, important: 1 }, { id: 3, important: true }])).toBe(1)
  })
})
