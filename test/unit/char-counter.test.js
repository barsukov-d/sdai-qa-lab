import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { countImportant, isImportant, searchNotes } from '../../src/notes.js'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

const KEY = 'qa-lab-notes'
const VOID = new Set(['input', 'meta', 'link', 'br', 'img', 'hr'])

// Минимальный фейковый элемент DOM — ровно столько, сколько нужно странице.
class FakeElement {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase()
    this.attrs = { ...attrs }
    this.children = []
    this.parentElement = null
    this.listeners = {}
    this.ownText = ''
    this.hidden = 'hidden' in attrs
    this.className = attrs.class ?? ''
    this.id = attrs.id ?? ''
    this.type = attrs.type ?? (tag === 'input' ? 'text' : '')
    this.checked = false
    this._value = attrs.value ?? ''
  }
  get value() {
    if (this.tagName === 'SELECT' && !this._value) {
      const opt = this.children.find((o) => 'selected' in o.attrs) ?? this.children[0]
      return opt ? opt.attrs.value ?? opt.textContent : ''
    }
    return this._value
  }
  set value(v) { this._value = String(v) }
  get textContent() { return this.ownText + this.children.map((c) => c.textContent).join('') }
  set textContent(v) { this.children = []; this.ownText = String(v) }
  get innerHTML() { return this.textContent }
  set innerHTML(v) {
    if (v !== '') throw new Error('фейковый DOM поддерживает только innerHTML = ""')
    this.children = []
    this.ownText = ''
  }
  get nextElementSibling() {
    // текстовые узлы разметки пропускаются, как в настоящем DOM
    const sibs = this.parentElement ? elementChildren(this.parentElement) : []
    return sibs[sibs.indexOf(this) + 1] ?? null
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') { this.ownText += n; continue }
      n.parentElement = this
      this.children.push(n)
    }
  }
  appendChild(n) { this.append(n); return n }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn) }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn) }
  dispatch(type) {
    const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true } }
    for (const fn of this.listeners[type] ?? []) fn.call(this, event)
    return event
  }
  *walk() { for (const c of this.children) { yield c; yield* c.walk() } }
  querySelectorAll(tag) { return [...this.walk()].filter((e) => e.tagName === tag.toUpperCase()) }
}

// Разбор <body> из public/index.html в дерево фейковых элементов (с порядком из исходника).
function buildBody(html) {
  const bodySrc = html.slice(html.search(/<body\b[^>]*>/i)).replace(/^<body\b[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '')
  const body = new FakeElement('body')
  const stack = [body]
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g
  let m
  while ((m = re.exec(bodySrc))) {
    const top = stack[stack.length - 1]
    if (m[4] !== undefined) { if (m[4].trim()) top.append(new FakeTextless(m[4].trim())); continue }
    const [, closing, rawTag, rawAttrs] = m
    const tag = rawTag.toLowerCase()
    if (closing) { if (top.tagName === tag.toUpperCase()) stack.pop(); continue }
    if (tag === 'script') { re.lastIndex = bodySrc.indexOf('</script>', re.lastIndex) + '</script>'.length; continue }
    const attrs = {}
    for (const a of rawAttrs.matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)"|\s*=\s*'([^']*)')?/g)) attrs[a[1]] = a[2] ?? a[3] ?? ''
    const el = new FakeElement(tag, attrs)
    top.append(el)
    if (!VOID.has(tag) && !/\/\s*$/.test(rawAttrs)) stack.push(el)
  }
  return body
}
// Текст из разметки: хранится как элемент-заглушка только ради textContent родителя.
class FakeTextless extends FakeElement {
  constructor(text) { super('#text'); this.ownText = text }
}
function elementChildren(el) { return el.children.filter((c) => !(c instanceof FakeTextless)) }

function loadPage(seed) {
  const html = read('../../public/index.html')
  const body = buildBody(html)
  const byId = (id) => [...body.walk()].find((e) => e.id === id) ?? null
  const store = new Map([[KEY, JSON.stringify(seed)]])
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  const document = {
    body,
    getElementById: byId,
    createElement: (tag) => new FakeElement(tag),
  }
  const src = read('../../public/app.js').replace(/^\s*import\s*\{[^}]*\}\s*from\s*['"][^'"]*notes\.js['"].*$/m, '')
  const context = vm.createContext({
    document,
    window: {},
    localStorage,
    fetch: () => Promise.reject(new Error('нет сервера')),
    searchNotes, countImportant, isImportant,
    console, Date, JSON, Promise, Object, Array, Error, Math, Number, String,
    setTimeout, clearTimeout, setImmediate,
  })
  vm.runInContext(src, context)
  return { byId, body, store }
}

const flush = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)) }

const RX = /^Символов:\s*(\d+)$/

function findCounter(body) {
  const matched = [...body.walk()].filter((e) => e.tagName !== '#TEXT' && RX.test(e.textContent.trim()))
  const leaves = matched.filter((e) => ![...e.walk()].some((d) => matched.includes(d)))
  expect(leaves.length, 'ровно один элемент «Символов: N»').toBe(1)
  for (let el = leaves[0]; el; el = el.parentElement) {
    expect(!el.hidden, `элемент «Символов: N» или его предок <${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}> скрыт атрибутом hidden`).toBe(true)
  }
  return leaves[0]
}
const n = (body) => Number(findCounter(body).textContent.trim().match(RX)[1])

function setup() {
  const { byId, body } = loadPage([])
  const type = async (v) => {
    byId('text').value = v
    byId('text').dispatch('input')
    await flush()
  }
  return { byId, body, type }
}

describe('счётчик «Символов: N» (критерии приёмки)', () => {
  it('[AC-1] при пустом поле «Текст заметки» под ним видна строка «Символов: 0» сразу после загрузки', async () => {
    const { byId, body } = setup()
    await flush()
    expect(byId('text').value).toBe('')
    expect(n(body)).toBe(0)

    const order = [...body.walk()]
    const iText = order.indexOf(byId('text'))
    const iCounter = order.indexOf(findCounter(body))
    const iList = order.indexOf(byId('list'))
    expect(iText).toBeGreaterThan(-1)
    expect(iList).toBeGreaterThan(-1)
    expect(iText).toBeLessThan(iCounter)
    expect(iCounter).toBeLessThan(iList)
  })

  it('[AC-2] при вводе N сразу равно числу символов в поле', async () => {
    const { body, type } = setup()
    await flush()
    await type('Привет мир')
    expect(n(body)).toBe(10)
    await type('Привет мир!')
    expect(n(body)).toBe(11)
    await type('')
    expect(n(body)).toBe(0)
    await type('abc') // вставка
    expect(n(body)).toBe(3)
  })

  it('[AC-3] после «Добавить» заметка добавлена, поле очищено, «Символов: 0»', async () => {
    const { byId, body, type } = setup()
    await flush()
    await type('Купить хлеб')
    expect(n(body)).toBe(11)

    const ev = byId('form').dispatch('submit')
    await flush()
    expect(ev.defaultPrevented).toBe(true)
    const items = byId('list').querySelectorAll('li')
    expect(items.some((li) => li.textContent.includes('Купить хлеб')), 'li «Купить хлеб» в #list').toBe(true)
    expect(byId('text').value).toBe('')
    expect(n(body)).toBe(0)
  })

  it('[AC-4] при удалении символа N сразу уменьшается на 1', async () => {
    const { body, type } = setup()
    await flush()
    await type('abcde')
    expect(n(body)).toBe(5)
    await type('abcd')
    expect(n(body)).toBe(4)
    await type('abc')
    expect(n(body)).toBe(3)
    await type('')
    expect(n(body)).toBe(0)
  })
})
