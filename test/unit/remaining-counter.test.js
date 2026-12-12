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

function counterAfterList(byId) {
  const list = byId('list')
  expect(list, '#list').not.toBeNull()
  const counter = list.nextElementSibling
  expect(counter, 'элемент сразу после списка').not.toBeNull()
  return counter
}
const counterText = (byId) => counterAfterList(byId).textContent.trim()

function checkboxOf(byId, noteText) {
  const items = byId('list').querySelectorAll('li')
  const li = items.find((item) => item.textContent.includes(noteText))
  expect(li, `пункт «${noteText}»`).toBeDefined()
  const box = li.querySelectorAll('input').find((i) => i.type === 'checkbox')
  expect(box, `чекбокс «${noteText}»`).toBeDefined()
  return box
}

describe('счётчик «Осталось: N из M заметок» (критерии приёмки)', () => {
  it('[AC-3] при N > 0 показывается «Осталось: N из M заметок» — несделанных из общего числа', async () => {
    const { byId } = loadPage([
      { id: 1, text: 'первая', priority: 'normal', done: false },
      { id: 2, text: 'вторая', priority: 'normal', done: true },
      { id: 3, text: 'третья', priority: 'normal', done: false },
    ])
    await flush()
    expect(counterText(byId)).toBe('Осталось: 2 из 3 заметок')

    // Счётчик расположен в разметке после списка, а не до него.
    const html = read('../../public/index.html')
    const listPos = html.search(/\bid\s*=\s*["']list["']/)
    expect(listPos).toBeGreaterThan(-1)
    const counterId = counterAfterList(byId).id
    expect(counterId, 'у счётчика есть id').toBeTruthy()
    const counterPos = html.search(new RegExp(`\\bid\\s*=\\s*["']${counterId}["']`))
    expect(counterPos).toBeGreaterThan(listPos)
  })

  it('[AC-1] когда все заметки сделаны, показывается «Все заметки сделаны»', async () => {
    const { byId } = loadPage([
      { id: 1, text: 'первая', priority: 'normal', done: true },
      { id: 2, text: 'вторая', priority: 'normal', done: true },
    ])
    await flush()
    expect(counterText(byId)).toBe('Все заметки сделаны')
  })

  it('[AC-2] когда заметок нет вовсе, показывается «Все заметки сделаны»', async () => {
    const { byId } = loadPage([])
    await flush()
    expect(counterText(byId)).toBe('Все заметки сделаны')
  })

  it('[AC-3] после добавления заметки N и M растут без перезагрузки', async () => {
    const { byId } = loadPage([
      { id: 1, text: 'первая', priority: 'normal', done: false },
      { id: 2, text: 'вторая', priority: 'normal', done: false },
      { id: 3, text: 'третья', priority: 'normal', done: true },
    ])
    await flush()
    expect(counterText(byId)).toBe('Осталось: 2 из 3 заметок')

    byId('text').value = 'тест AC-3'
    const event = byId('form').dispatch('submit')
    await flush()
    expect(event.defaultPrevented).toBe(true)
    expect(counterText(byId)).toBe('Осталось: 3 из 4 заметок')
  })

  it('[AC-4] отметка последней несделанной переключает на «Все заметки сделаны», снятие возвращает «Осталось: N из M заметок»', async () => {
    const { byId } = loadPage([
      { id: 1, text: 'первая', priority: 'normal', done: false },
      { id: 2, text: 'вторая', priority: 'normal', done: true },
      { id: 3, text: 'третья', priority: 'normal', done: true },
    ])
    await flush()
    expect(counterText(byId)).toBe('Осталось: 1 из 3 заметок')

    const box = checkboxOf(byId, 'первая')
    box.checked = true
    box.dispatch('change')
    await flush()
    expect(counterText(byId)).toBe('Все заметки сделаны')

    // список перерисовывается — берём чекбокс той же заметки заново
    const sameBox = checkboxOf(byId, 'первая')
    expect(sameBox.checked).toBe(true)
    sameBox.checked = false
    sameBox.dispatch('change')
    await flush()
    expect(counterText(byId)).toBe('Осталось: 1 из 3 заметок')
  })
})
