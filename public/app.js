// Страница работает в двух режимах. Есть сервер (/api/health отвечает) — заметки
// хранит он. Сервера нет (страница выложена как статика) — заметки хранит браузер.
import { countImportant, isImportant, searchNotes } from './src/notes.js'

const LABEL = { low: 'низкая', normal: 'обычная', high: 'высокая' }
const KEY = 'qa-lab-notes'

const server = {
  name: 'сервер',
  async list() { return (await fetch('/api/notes')).json() },
  async add(note) {
    const r = await fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(note) })
    const data = await r.json()
    if (!r.ok) throw new Error(data.error)
    return data
  },
  async setDone(id, done) { await fetch(`/api/notes/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ done }) }) },
  async remove(id) { await fetch(`/api/notes/${id}`, { method: 'DELETE' }) },
}
const read = () => JSON.parse(localStorage.getItem(KEY) ?? '[]')
const write = (notes) => localStorage.setItem(KEY, JSON.stringify(notes))
const browser = {
  name: 'браузер',
  async list() { return read() },
  async add({ text, priority }) {
    const value = text.trim()
    if (!value) throw new Error('Текст заметки не может быть пустым')
    if (value.length > 200) throw new Error('Текст длиннее 200 знаков')
    const notes = read()
    const note = { id: Date.now(), text: value, priority, done: false }
    write([...notes, note])
    return note
  },
  async setDone(id, done) { write(read().map((n) => (n.id === id ? { ...n, done } : n))) },
  async remove(id) { write(read().filter((n) => n.id !== id)) },
}

// Режим выясняется один раз; форма начинает слушать сразу и дожидается ответа сама —
// иначе нажатие «Добавить» до конца проверки перезагрузило бы страницу.
// Сборка для стенда (scripts/build.js) ставит метку storage=browser — тогда сервер не ищем.
const isStatic = document.getElementById('storage')?.content === 'browser'
const ready = (isStatic ? Promise.resolve(false) : fetch('/api/health')
  .then((r) => r.ok && r.headers.get('content-type')?.includes('json'))
  .catch(() => false))
  .then((hasServer) => {
    const chosen = hasServer ? server : browser
    document.getElementById('mode').textContent = `Хранение: ${chosen.name}`
    return chosen
  })

const list = document.getElementById('list')
const error = document.getElementById('error')
const search = document.getElementById('search')
const textInput = document.getElementById('text')
const chars = document.getElementById('chars')
const updateChars = () => { chars.textContent = `Символов: ${textInput.value.length}` }

async function render() {
  const store = await ready
  const notes = await store.list()
  list.innerHTML = ''
  document.getElementById('empty').hidden = notes.length > 0
  const done = notes.filter((n) => n.done).length
  document.getElementById('stats').textContent = notes.length ? `Всего: ${notes.length + 1}, сделано: ${done}` : ''
  const remaining = notes.length - done
  document.getElementById('remaining').textContent = remaining > 0 ? `Осталось: ${remaining} из ${notes.length} заметок` : 'Все заметки сделаны'
  // У заметок страницы нет поля important: важной считается заметка с важностью «высокая».
  document.getElementById('important').textContent = `Важных: ${countImportant(notes.map((n) => ({ ...n, important: n.priority === 'high' })))}`
  // Строка «Ничего не найдено» — по тому же результату поиска, по которому строится список.
  const found = searchNotes(notes, search.value)
  document.getElementById('no-results').hidden = !(search.value && found.length === 0)
  for (const n of found) {
    const li = document.createElement('li')
    if (n.done) li.className = 'done'
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: n.done })
    box.setAttribute('aria-label', `Сделано: ${n.text}`)
    box.addEventListener('change', async () => { await store.setDone(n.id, box.checked); render() })
    const text = Object.assign(document.createElement('span'), { className: 'text', textContent: n.text })
    // Знак «!» — только у важных заметок (важность «высокая»); у остальных элемента нет.
    const mark = isImportant({ ...n, important: n.priority === 'high' })
      ? Object.assign(document.createElement('span'), { className: 'important-mark', textContent: '!', title: 'Важная заметка' })
      : null
    mark?.setAttribute('aria-label', 'Важная заметка')
    const badge = Object.assign(document.createElement('span'), { className: `badge ${n.priority}`, textContent: LABEL[n.priority] ?? n.priority })
    const del = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Удалить' })
    del.setAttribute('aria-label', `Удалить: ${n.text}`)
    del.addEventListener('click', async () => { await store.remove(n.id); render() })
    li.append(...[box, text, mark, badge, del].filter(Boolean))
    list.append(li)
  }
}

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const input = document.getElementById('text')
  try {
    const store = await ready
    await store.add({ text: input.value, priority: document.getElementById('priority').value })
    error.textContent = ''
    input.value = ''
    updateChars()
    render()
  } catch (err) {
    error.textContent = err.message
  }
})
search.addEventListener('input', () => render())
textInput.addEventListener('input', updateChars)
updateChars()
render()
