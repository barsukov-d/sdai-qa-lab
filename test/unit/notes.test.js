import { describe, it, expect } from 'vitest'
import { createStore, searchNotes } from '../../src/notes.js'

describe('правила заметок', () => {
  it('добавляет заметку с обычной важностью по умолчанию', () => {
    const store = createStore()
    const note = store.add({ text: '  купить молоко  ' })
    expect(note).toMatchObject({ text: 'купить молоко', priority: 'normal', done: false })
  })
  it('не принимает пустой текст', () => {
    expect(() => createStore().add({ text: '   ' })).toThrow('пустым')
  })
  it('не принимает текст длиннее 200 знаков', () => {
    expect(() => createStore().add({ text: 'я'.repeat(201) })).toThrow('длиннее')
  })
  it('считает сделанные и открытые', () => {
    const store = createStore()
    const a = store.add({ text: 'раз' })
    store.add({ text: 'два' })
    store.setDone(a.id, true)
    expect(store.stats()).toEqual({ total: 2, done: 1, open: 1 })
  })
})

describe('поиск по заметкам', () => {
  const notes = [
    { id: 1, text: 'Купить Молоко' },
    { id: 2, text: 'молоко для кота' },
    { id: 3, text: 'Позвонить маме' },
  ]
  it('ищет без учёта регистра и сохраняет порядок', () => {
    expect(searchNotes(notes, 'МОЛОКО')).toEqual([notes[0], notes[1]])
    expect(searchNotes(notes, 'молоко')).toEqual([notes[0], notes[1]])
  })
  it('пустая строка возвращает все заметки', () => {
    expect(searchNotes(notes, '')).toEqual(notes)
  })
  it('нет совпадений — пустой список', () => {
    expect(searchNotes(notes, 'xyz')).toEqual([])
  })
  it('не меняет входной массив', () => {
    const copy = [...notes]
    searchNotes(notes, 'мол')
    expect(notes).toEqual(copy)
  })
})
