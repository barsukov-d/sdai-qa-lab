import { describe, it, expect } from 'vitest'
import { sortByImportance } from '../../src/notes.js'

const ids = (list) => list.map((n) => n.id)

describe('сортировка по важности (AQA)', () => {
  it('[AC-1] важные заметки идут раньше неважных, набор элементов не меняется', () => {
    const input = [{ id: 1, important: false }, { id: 2, important: true }, { id: 3 }, { id: 4, important: true }]
    const res = sortByImportance(input)
    expect(ids(res)).toEqual([2, 4, 1, 3])
    expect(res).toHaveLength(4)
    expect(new Set(res)).toEqual(new Set(input))
  })

  it('[AC-1] важной считается только important === true (1 и строка "true" — неважные)', () => {
    const input = [{ id: 1 }, { id: 2, important: 1 }, { id: 3, important: 'true' }, { id: 4, important: true }]
    expect(ids(sortByImportance(input))).toEqual([4, 1, 2, 3])
  })

  it('[AC-2] внутри групп сохраняется исходный порядок', () => {
    const mixed = [
      { id: 1, important: true },
      { id: 2, important: false },
      { id: 3, important: true },
      { id: 4, important: false },
      { id: 5, important: true },
    ]
    expect(ids(sortByImportance(mixed))).toEqual([1, 3, 5, 2, 4])

    const onlyUnimportant = [{ id: 5, important: false }, { id: 3 }, { id: 1, important: false }, { id: 4 }]
    expect(ids(sortByImportance(onlyUnimportant))).toEqual([5, 3, 1, 4])

    const onlyImportant = [{ id: 6, important: true }, { id: 2, important: true }, { id: 9, important: true }]
    expect(ids(sortByImportance(onlyImportant))).toEqual([6, 2, 9])
  })

  it('[AC-2] стабильность на 30 элементах: важные, затем неважные, каждая группа в исходном порядке', () => {
    const input = Array.from({ length: 30 }, (_, k) => {
      const i = k + 1
      return { id: i, important: i % 3 === 0 }
    })
    const expected = [
      ...input.filter((n) => n.important).map((n) => n.id),
      ...input.filter((n) => !n.important).map((n) => n.id),
    ]
    expect(ids(sortByImportance(input))).toEqual(expected)
  })

  it('[AC-3] пустой список возвращает новый пустой массив', () => {
    const input = []
    const res = sortByImportance(input)
    expect(res).toEqual([])
    expect(res.length).toBe(0)
    expect(res).not.toBe(input)
  })

  it('[AC-4] исходный массив не изменяется, возвращается новый', () => {
    const input = [{ id: 1, important: false, text: 'a' }, { id: 2, important: true, text: 'b' }]
    const copy = structuredClone(input)
    const res = sortByImportance(input)
    expect(input).toEqual(copy)
    expect(ids(input)).toEqual([1, 2])
    expect(res).not.toBe(input)
    expect(ids(res)).toEqual([2, 1])
  })

  it('[AC-4] замороженный входной массив не вызывает ошибку', () => {
    const input = Object.freeze([{ id: 1, important: false, text: 'a' }, { id: 2, important: true, text: 'b' }])
    let res
    expect(() => {
      res = sortByImportance(input)
    }).not.toThrow()
    expect(ids(res)).toEqual([2, 1])
  })
})
