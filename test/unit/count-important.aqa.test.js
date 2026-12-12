import { describe, it, expect } from 'vitest'
import { countImportant } from '../../src/notes.js'

describe('подсчёт важных заметок (AQA)', () => {
  it('[AC-2] countImportant([]) возвращает 0', () => {
    expect(countImportant([])).toBe(0)
  })

  it('[AC-3] из трёх заметок две с important = true — возвращает 2', () => {
    const input = [{ id: 1, important: true }, { id: 2, important: false }, { id: 3, important: true }]
    const snapshot = structuredClone(input)
    expect(countImportant(input)).toBe(2)
    expect(input).toEqual(snapshot)
  })
})
