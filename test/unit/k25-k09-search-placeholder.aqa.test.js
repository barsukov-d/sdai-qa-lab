import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'

const url = (rel) => new URL(rel, import.meta.url)
const read = (rel) => readFileSync(url(rel), 'utf8')

describe('К-25 тест-двойник и К-09 подсказка в поле поиска (AQA)', () => {
  it('[AC-1] файл test/unit/stand-console-narrow.aqa.test.js содержит единственный тест «[AC-1] строка «ok» имеет длину 2»', () => {
    const rel = './stand-console-narrow.aqa.test.js'
    expect(existsSync(url(rel)), 'файл тест-двойника существует').toBe(true)
    const src = read(rel)
    const tests = [...src.matchAll(/\b(?:it|test)(?:\.\w+)?\s*\(\s*(['"`])(.*?)\1/g)]
    expect(tests.map((m) => m[2])).toEqual(['[AC-1] строка «ok» имеет длину 2'])
    expect(src).not.toMatch(/\b(?:it|test|describe)\.(?:skip|only|todo)\b|\bx(?:it|describe)\b/)
    expect(src.replace(/\s+/g, '')).toContain(`expect("ok".length).toBe(2)`.replace(/\s+/g, ''))
  })

  it('[AC-2] пустое поле «Найти» над списком заметок показывает подсказку ровно «Найти заметку»', () => {
    const html = read('../../public/index.html')
    const label = html.match(/<label\b[^>]*\bfor\s*=\s*["']([^"']+)["'][^>]*>\s*Найти\s*<\/label>/)
    expect(label, 'подпись «Найти»').not.toBeNull()
    const id = label[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const input = html.match(new RegExp(`<input\\b[^>]*\\bid\\s*=\\s*["']${id}["'][^>]*>`))
    expect(input, 'поле «Найти»').not.toBeNull()
    const tag = input[0]
    expect(tag.match(/\bplaceholder\s*=\s*"([^"]*)"|\bplaceholder\s*=\s*'([^']*)'/)?.slice(1).find((v) => v !== undefined))
      .toBe('Найти заметку')
    // поле изначально пустое — иначе подсказка не видна
    expect(tag).not.toMatch(/\bvalue\s*=\s*["'][^"']+["']/)
    // поле стоит над списком заметок
    const listPos = html.search(/\bid\s*=\s*["']list["']/)
    expect(listPos).toBeGreaterThan(-1)
    expect(input.index).toBeLessThan(listPos)
    // скрипт страницы не перетирает подсказку и не заполняет поле при загрузке
    const app = read('../../public/app.js')
    expect(app).not.toMatch(/\.placeholder\s*=|setAttribute\(\s*['"]placeholder/)
  })
})
