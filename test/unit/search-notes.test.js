import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { searchNotes } from '../../src/notes.js'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

describe('поиск по заметкам (критерии приёмки)', () => {
  const notes = [
    { id: 1, text: 'Купить Молоко' },
    { id: 2, text: 'молоко для кота' },
    { id: 3, text: 'Позвонить маме' },
  ]

  it('[AC-1] над списком заметок есть поле с подписью «Найти»', () => {
    const html = read('../../public/index.html')
    const inputs = [...html.matchAll(/<input\b[^>]*>/gi)]
    const labelled = inputs.find((m) => {
      const tag = m[0]
      if (/\bplaceholder\s*=\s*["']Найти["']/.test(tag)) return true
      const id = tag.match(/\bid\s*=\s*["']([^"']+)["']/)?.[1]
      if (!id) return false
      const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`<label\\b[^>]*\\bfor\\s*=\\s*["']${esc}["'][^>]*>\\s*Найти\\s*</label>`).test(html)
    })
    expect(labelled, 'input с подписью «Найти»').toBeDefined()
    const listPos = html.search(/\bid\s*=\s*["']list["']/)
    expect(listPos).toBeGreaterThan(-1)
    expect(labelled.index).toBeLessThan(listPos)
  })

  it('[AC-4] searchNotes ищет без учёта регистра и сохраняет порядок', () => {
    expect(searchNotes(notes, 'МОЛОКО')).toEqual([notes[0], notes[1]])
    expect(searchNotes(notes, 'молоко')).toEqual([notes[0], notes[1]])
  })

  it('[AC-5] searchNotes с пустым запросом возвращает все заметки', () => {
    expect(searchNotes(notes, '')).toEqual(notes)
  })

  it('[AC-6] searchNotes без совпадений возвращает []', () => {
    expect(searchNotes(notes, 'xyz')).toEqual([])
  })

  it('[AC-7] страница фильтрует список функцией searchNotes из src/notes.js', () => {
    const app = read('../../public/app.js')
    expect(app).toMatch(/import\s*\{[^}]*\bsearchNotes\b[^}]*\}\s*from\s*['"][^'"]*notes\.js['"]/)
    expect(app).toMatch(/\bsearchNotes\s*\(/)
    expect(app).not.toMatch(/toLowerCase\(\)[^;\n]*\.includes\(|includes\([^)]*toLowerCase/)
    expect(app).not.toMatch(/toLocaleLowerCase\(\)[^;\n]*\.includes\(/)
  })
})
