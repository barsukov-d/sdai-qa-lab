import { describe, it, expect } from 'vitest'
import { sortByImportance } from '../../src/notes.js'

const ids = (list) => list.map((n) => n.id)

describe('сортировка по важности (критерии приёмки)', () => {
  it('[AC-1] важные заметки идут раньше неважных', () => {
    const input = [{ id: 1, important: false }, { id: 2, important: true }, { id: 3 }, { id: 4, important: true }]
    const result = sortByImportance(input)
    expect(ids(result)).toEqual([2, 4, 1, 3])
    expect(result).toHaveLength(input.length)
    expect(new Set(result)).toEqual(new Set(input))
  })

  it('[AC-1] важной считается только important === true', () => {
    const input = [{ id: 1, important: 'true' }, { id: 2, important: 1 }, { id: 3, important: true }]
    expect(ids(sortByImportance(input))).toEqual([3, 1, 2])
  })

  it('[AC-2] внутри групп сохраняется исходный порядок', () => {
    const input = [
      { id: 1, important: true },
      { id: 2, important: false },
      { id: 3, important: true },
      { id: 4, important: false },
      { id: 5, important: true },
    ]
    expect(ids(sortByImportance(input))).toEqual([1, 3, 5, 2, 4])
  })

  it('[AC-2] только неважные или только важные — порядок не меняется', () => {
    const plain = [{ id: 3 }, { id: 1, important: false }, { id: 2 }]
    const important = [{ id: 5, important: true }, { id: 4, important: true }, { id: 6, important: true }]
    expect(ids(sortByImportance(plain))).toEqual([3, 1, 2])
    expect(ids(sortByImportance(important))).toEqual([5, 4, 6])
  })

  it('[AC-3] пустой массив возвращает новый пустой массив', () => {
    const input = []
    const result = sortByImportance(input)
    expect(result).toEqual([])
    expect(result).not.toBe(input)
  })

  it('[AC-4] исходный массив не изменяется', () => {
    const input = [{ id: 3 }, { id: 1, important: false, text: 'a' }, { id: 2, important: true, text: 'b' }]
    const copy = structuredClone(input)
    const result = sortByImportance(input)
    expect(input).toStrictEqual(copy)
    expect(ids(input)).toEqual([3, 1, 2])
    expect(result).not.toBe(input)
    expect(ids(result)).toEqual([2, 3, 1])
  })

  it('[AC-4] вход с null и undefined не изменяется', () => {
    const input = [null, { id: 1, important: false }, undefined, { id: 2, important: true }, null]
    const copy = [...input].map((x) => x && { ...x })
    const result = sortByImportance(input)
    expect(input).toStrictEqual(copy)
    expect(result).not.toBe(input)
  })

  it('[AC-5] null и undefined не роняют функцию и идут в конце в исходном порядке', () => {
    const input = [null, { id: 1, important: false }, undefined, { id: 2, important: true }, null]
    let result
    expect(() => {
      result = sortByImportance(input)
    }).not.toThrow()
    expect(result).toStrictEqual([{ id: 2, important: true }, { id: 1, important: false }, null, undefined, null])
    expect(result).toHaveLength(5)
  })

  it('[AC-5] вход только из null и undefined сохраняет порядок', () => {
    expect(sortByImportance([undefined, null])).toEqual([undefined, null])
  })
})
