import { describe, it, expect } from 'vitest'
import { countDone } from '../../src/notes.js'

describe('счёт выполненных (критерии приёмки)', () => {
  it('[AC-1] для пустого массива возвращает 0', () => {
    expect(countDone([])).toBe(0)
  })

  it('[AC-2] из трёх заметок две выполнены — возвращает 2', () => {
    const input = [{ id: 1, done: true }, { id: 2, done: false }, { id: 3, done: true }]
    const snapshot = structuredClone(input)
    expect(countDone(input)).toBe(2)
    expect(input).toEqual(snapshot)
  })

  it('выполненной считается только done === true', () => {
    expect(countDone([{ id: 1, done: 'true' }, { id: 2, done: 1 }, { id: 3, done: true }])).toBe(1)
  })
})
