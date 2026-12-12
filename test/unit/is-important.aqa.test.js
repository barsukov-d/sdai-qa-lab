import { describe, it, expect } from 'vitest'
import { isImportant } from '../../src/notes.js'

describe('признак важности заметки (AQA)', () => {
  it('[AC-3] isImportant возвращает true для {important:true} и false для {}', () => {
    expect(isImportant({ important: true })).toBe(true)
    expect(isImportant({})).toBe(false)
  })
})
