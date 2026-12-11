// Правила заметок. Один модуль — и для сервера, и для страницы, и для тестов.
// Страница загружает его в браузере, поэтому здесь нельзя импортировать модули Node.
export const PRIORITIES = ['low', 'normal', 'high']
export const MAX_LENGTH = 200

export class ValidationError extends Error {}

export function createStore() {
  let seq = 0
  const items = new Map()
  const need = (id) => {
    const note = items.get(Number(id))
    if (!note) throw new ValidationError('Заметка не найдена')
    return note
  }
  return {
    list: () => [...items.values()],
    get: (id) => ({ ...need(id) }),
    add({ text, priority = 'normal' } = {}) {
      const value = String(text ?? '').trim()
      if (!value) throw new ValidationError('Текст заметки не может быть пустым')
      if (value.length > MAX_LENGTH) throw new ValidationError(`Текст длиннее ${MAX_LENGTH} знаков`)
      if (!PRIORITIES.includes(priority)) throw new ValidationError('Неизвестная важность')
      const note = { id: ++seq, text: value, priority, done: false, createdAt: new Date().toISOString() }
      items.set(note.id, note)
      return { ...note }
    },
    setDone(id, done) {
      const note = need(id)
      note.done = Boolean(done)
      return { ...note }
    },
    remove(id) {
      need(id)
      items.delete(Number(id))
    },
    stats() {
      const all = [...items.values()]
      return {
        total: all.length,
        done: all.filter((n) => n.done).length,
        open: all.filter((n) => !n.done).length,
        important: all.filter((n) => n.priority === 'high').length,
      }
    },
  }
}

// Поиск: заметки, в тексте которых есть строка запроса без учёта регистра, в исходном
// порядке. Пустой запрос — все заметки. Входной массив не меняется.
export function searchNotes(notes, query) {
  const needle = String(query ?? '').toLowerCase()
  if (!needle) return [...notes]
  return notes.filter((n) => String(n.text ?? '').toLowerCase().includes(needle))
}

// Сортировка по важности: сначала заметки с important === true, затем остальные, в конце
// элементы null/undefined; внутри каждой группы исходный порядок сохраняется.
// Возвращает новый массив, входной не меняется.
export function sortByImportance(notes) {
  const present = notes.filter((n) => n != null)
  return [
    ...present.filter((n) => n.important === true),
    ...present.filter((n) => n.important !== true),
    ...notes.filter((n) => n == null),
  ]
}

// Счёт выполненных: число заметок со строгим done === true; элементы null/undefined
// пропускаются. Входной массив не меняется.
export function countDone(notes) {
  return notes.filter((n) => n?.done === true).length
}

// Длина самой длинной заметки: наибольшая длина текста среди заметок; отсутствующий текст
// считается пустой строкой, элементы null/undefined пропускаются. Пустой массив — 0.
// Входной массив не меняется.
export function longestText(notes) {
  return notes.reduce((max, n) => (n == null ? max : Math.max(max, String(n.text ?? '').length)), 0)
}

// Счёт важных: число заметок со строгим important === true; элементы null/undefined
// пропускаются. Входной массив не меняется.
export function countImportant(notes) {
  return notes.filter((n) => n?.important === true).length
}

// Важная заметка: строгое important === true; для null/undefined и любых других значений —
// false. Входной объект не меняется.
export function isImportant(note) {
  return note?.important === true
}
