import { describe, it, expect } from 'vitest'
import { isImportant } from '../../src/notes.js'

describe('важность заметки (критерии приёмки)', () => {
  it('[AC-3] isImportant({important:true}) возвращает true', () => {
    expect(isImportant({ important: true })).toBe(true)
  })

  it('[AC-3] isImportant({}) возвращает false', () => {
    expect(isImportant({})).toBe(false)
  })

  it('важной считается только important === true; null/undefined не бросают ошибку', () => {
    expect(isImportant({ important: 'true' })).toBe(false)
    expect(isImportant({ important: 1 })).toBe(false)
    expect(isImportant({ important: false })).toBe(false)
    expect(isImportant(null)).toBe(false)
    expect(isImportant(undefined)).toBe(false)
  })

  it('входной объект не меняется', () => {
    const input = { id: 1, important: true }
    const snapshot = structuredClone(input)
    isImportant(input)
    expect(input).toEqual(snapshot)
  })
})
