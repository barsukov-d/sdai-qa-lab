import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { searchNotes } from '../../src/notes.js'

const root = fileURLToPath(new URL('../../public/', import.meta.url))
const html = readFileSync(root + 'index.html', 'utf8')
const appSrc = readFileSync(root + 'app.js', 'utf8')

const LABEL_TEXT = 'Текст заметки'
const PLACEHOLDER = 'Что нужно сделать?'

// Разбор атрибутов открывающего тега.
const attrsOf = (tag) => {
  const attrs = {}
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    if (m.index === 0) continue // имя тега
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return attrs
}
const tagsOf = (name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => ({ raw: m[0], index: m.index, attrs: attrsOf(m[0]) }))
const fieldTags = () => [...tagsOf('input'), ...tagsOf('textarea')]

// Поле, связанное с подписью «Текст заметки»: label for=id, обёртка label или aria-label.
function findFieldByLabel(text) {
  const found = []
  for (const m of html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) {
    const inner = m[2]
    const labelText = inner.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
    if (!labelText.includes(text)) continue
    const forId = attrsOf(`<label ${m[1]}>`).for
    if (forId) {
      const f = fieldTags().find((t) => t.attrs.id === forId)
      if (f) found.push(f)
    }
    const nested = inner.match(/<(input|textarea)\b[^>]*>/i)
    if (nested) found.push({ raw: nested[0], attrs: attrsOf(nested[0]) })
  }
  for (const f of fieldTags()) if (f.attrs['aria-label'] === text) found.push(f)
  return found
}

// Минимальный фейковый DOM для выполнения public/app.js.
class FakeEl {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase()
    this.attributes = { ...attrs }
    this.listeners = {}
    this.children = []
    this.textContent = ''
    this.hidden = false
    this.className = attrs.class ?? ''
    this.id = attrs.id ?? ''
    this.value = attrs.value ?? ''
    this.placeholder = attrs.placeholder ?? ''
    this.content = attrs.content
  }
  setAttribute(k, v) { this.attributes[k] = String(v) }
  getAttribute(k) { return this.attributes[k] ?? null }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) }
  dispatch(type, extra = {}) {
    const ev = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...extra }
    return Promise.all((this.listeners[type] ?? []).map((fn) => fn(ev))).then(() => ev)
  }
  append(...els) { this.children.push(...els) }
  set innerHTML(v) { if (v === '') this.children = [] }
  get innerHTML() { return '' }
}

function buildDocument() {
  const byId = new Map()
  for (const m of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\bid\s*=[^>]*>/g)) {
    const attrs = attrsOf(m[0])
    const el = new FakeEl(m[1], attrs)
    if (m[1].toLowerCase() === 'select') {
      const rest = html.slice(m.index)
      const body = rest.slice(0, rest.search(/<\/select>/i))
      const opts = [...body.matchAll(/<option\b[^>]*>/gi)].map((o) => attrsOf(o[0]))
      el.value = (opts.find((o) => 'selected' in o) ?? opts[0])?.value ?? ''
    }
    byId.set(attrs.id, el)
  }
  return {
    byId,
    getElementById: (id) => byId.get(id) ?? null,
    querySelector: (sel) => (sel.startsWith('#') ? byId.get(sel.slice(1)) ?? null : null),
    createElement: (tag) => new FakeEl(tag),
  }
}

const jsonResponse = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
  json: async () => data,
})

const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)) }

describe('К-09б Подсказка поля заметки', () => {
  it('[AC-1] у поля с подписью «Текст заметки» placeholder «Что нужно сделать?», подсказки «Новая заметка» нет', () => {
    const fields = findFieldByLabel(LABEL_TEXT)
    expect(fields.length).toBeGreaterThan(0)
    for (const f of fields) expect(f.attrs.placeholder).toBe(PLACEHOLDER)
    // Поле пустое — подсказка видна.
    for (const f of fields) expect(f.attrs.value ?? '').toBe('')
    const placeholders = fieldTags().map((t) => t.attrs.placeholder).filter((p) => p !== undefined)
    expect(placeholders).not.toContain('Новая заметка')
    expect(html).not.toMatch(/placeholder\s*=\s*["']?Новая заметка/)
  })

  it('[AC-2] после добавления «Купить хлеб» поле «Текст заметки» очищается и снова показывает «Что нужно сделать?»', async () => {
    const document = buildDocument()
    const [field] = findFieldByLabel(LABEL_TEXT)
    expect(field?.attrs.id).toBeTruthy()
    const input = document.getElementById(field.attrs.id)
    expect(input.placeholder).toBe(PLACEHOLDER)

    const notes = []
    let nextId = 1
    const fetch = async (url, opts = {}) => {
      const method = (opts.method ?? 'GET').toUpperCase()
      if (url === '/api/health') return jsonResponse({ ok: true })
      if (url === '/api/notes' && method === 'GET') return jsonResponse(notes.map((n) => ({ ...n })))
      if (url === '/api/notes' && method === 'POST') {
        const body = JSON.parse(opts.body)
        const note = { id: nextId++, text: body.text.trim(), priority: body.priority, done: false }
        notes.push(note)
        return jsonResponse(note, 201)
      }
      throw new Error(`unexpected fetch ${method} ${url}`)
    }
    const storage = new Map()
    const localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }

    // ESM-импорт заменяется на передачу той же функции из src/notes.js — иначе vm.Script не выполнит модуль.
    const code = appSrc.replace(/^\s*import\s*\{\s*searchNotes\s*\}\s*from\s*['"][^'"]+['"]\s*;?/m, 'const { searchNotes } = __deps;')
    expect(code).not.toMatch(/^\s*import\s/m)
    const ctx = vm.createContext({ document, fetch, localStorage, __deps: { searchNotes }, setTimeout, Promise, JSON, Date, console })
    vm.runInContext(`(async () => {\n${code}\n})()`, ctx)
    await flush()

    // Ввод «Купить хлеб» и нажатие «Добавить» (submit формы).
    input.value = 'Купить хлеб'
    await input.dispatch('input')
    const form = document.getElementById('form')
    const ev = await form.dispatch('submit')
    await flush()

    expect(ev.defaultPrevented).toBe(true)
    expect(document.getElementById('error').textContent).toBe('')
    expect(notes.map((n) => n.text)).toEqual(['Купить хлеб'])
    const list = document.getElementById('list')
    const shown = list.children.flatMap((li) => li.children).filter((c) => c.className === 'text').map((c) => c.textContent)
    expect(shown).toEqual(['Купить хлеб'])

    expect(input.value).toBe('')
    expect(input.placeholder).toBe(PLACEHOLDER)
  })
})
