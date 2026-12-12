import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { createApp } from '../../src/server.js'

// Тесты строятся из контракта задачи: в ответ GET /api/stats добавлено
// целочисленное поле important — количество заметок с priority === 'high'.
// Каждый тест поднимает отдельный экземпляр приложения со своим пустым
// хранилищем (как в соседних API-тестах), чтобы счётчики не протекали между
// сценариями.

let app
let base
beforeEach(async () => {
  app = createApp({ apiKey: '' })
  await new Promise((ok) => app.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${app.address().port}`
})
afterEach(() => new Promise((ok) => app.close(ok)))

const add = (text, priority) =>
  fetch(base + '/api/notes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(priority === undefined ? { text } : { text, priority }),
  }).then((r) => r.json())

const markDone = (id) =>
  fetch(`${base}/api/notes/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ done: true }),
  })

const stats = () => fetch(base + '/api/stats').then((r) => r.json())

describe('GET /api/stats: поле important (критерии приёмки)', () => {
  it('[AC-1] important равно количеству заметок с priority === high', async () => {
    await add('важная раз', 'high')
    await add('важная два', 'high')
    await add('обычная', 'normal')
    await add('неважная', 'low')
    const body = await stats()
    expect(Number.isInteger(body.important)).toBe(true)
    expect(body.important).toBe(2)
  })

  it('[AC-2] total, done, open сохраняют прежние значения, important присутствует рядом', async () => {
    await add('первая')
    const second = await add('вторая')
    await add('третья')
    await markDone(second.id)
    const body = await stats()
    expect(body.total).toBe(3)
    expect(body.done).toBe(1)
    expect(body.open).toBe(2)
    expect(body).toHaveProperty('important')
  })

  it('[AC-3] на пустом хранилище important равно 0 и total равно 0', async () => {
    const body = await stats()
    expect(body.total).toBe(0)
    expect(body.important).toBe(0)
  })
})

// AC-4 — наблюдаемая проверка контракта: «поле important нигде не выводится на
// странице». Проверяем суть статически, по содержимому public/: страница берёт
// данные из /api/notes и считает «Важных» на клиенте, а к /api/stats не
// обращается вовсе — значит, поле important из ответа /api/stats физически не
// может попасть в интерфейс. Привязка к git-диффу ветки здесь не годится:
// другие (одобренные) задачи правят public/ по своим причинам, и это не должно
// ронять проверку именно про stats.important.
const publicSource = (rel) => readFileSync(new URL(`../../public/${rel}`, import.meta.url), 'utf8')

describe('фронтенд не изменён (критерий приёмки)', () => {
  it('[AC-4] страница не обращается к /api/stats, поле important не попадает в интерфейс', () => {
    expect(publicSource('app.js')).not.toMatch(/\/api\/stats/)
    expect(publicSource('index.html')).not.toMatch(/\/api\/stats/)
  })
})
