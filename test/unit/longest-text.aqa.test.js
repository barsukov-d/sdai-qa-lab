import { describe, it, expect } from 'vitest'
import { longestText } from '../../src/notes.js'

describe('длина самой длинной заметки (AQA)', () => {
  it('[AC-1] longestText([]) возвращает 0', () => {
    expect(longestText([])).toBe(0)
  })

  it('[AC-2] для заметок «a», «abc», «ab» возвращает 3', () => {
    expect(longestText([{ id: 1, text: 'a' }, { id: 2, text: 'abc' }, { id: 3, text: 'ab' }])).toBe(3)
    expect(longestText([{ id: 1, text: 'abcde' }, { id: 2, text: 'a' }])).toBe(5)
  })
})
