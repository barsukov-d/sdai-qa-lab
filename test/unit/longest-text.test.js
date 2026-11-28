import { describe, it, expect } from 'vitest'
import { longestText } from '../../src/notes.js'

describe('длина самой длинной заметки (критерии приёмки)', () => {
  it('[AC-1] для пустого массива возвращает 0', () => {
    expect(longestText([])).toBe(0)
  })

  it('[AC-2] для текстов «a», «abc», «ab» возвращает 3', () => {
    const input = [{ id: 1, text: 'a' }, { id: 2, text: 'abc' }, { id: 3, text: 'ab' }]
    const snapshot = structuredClone(input)
    expect(longestText(input)).toBe(3)
    expect(input).toEqual(snapshot)
  })

  it('null/undefined и заметки без текста не ломают подсчёт', () => {
    expect(longestText([null, undefined])).toBe(0)
    expect(longestText([null, { id: 1 }, { id: 2, text: 'ab' }, undefined])).toBe(2)
  })
})
