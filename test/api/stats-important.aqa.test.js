import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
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

// AC-4 — наблюдаемая проверка контракта: «Ревью диффа: в public/ нет изменений,
// поле important нигде не выводится на странице». Проверяем статически:
// изменения этой ветки относительно main не затрагивают ни одного файла из
// public/. Если ветки main/origin/main в окружении нет (например, мелкий клон),
// тест пропускается с понятной причиной, а не падает.
function changedPublicFiles() {
  const candidates = ['main', 'origin/main']
  for (const ref of candidates) {
    try {
      const mergeBase = execFileSync('git', ['merge-base', ref, 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      const out = execFileSync('git', ['diff', '--name-only', mergeBase, 'HEAD', '--', 'public/'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      return out ? out.split('\n') : []
    } catch {
      // пробуем следующую ссылку
    }
  }
  return null
}

describe('фронтенд не изменён (критерий приёмки)', () => {
  it('[AC-4] каталог public/ не изменён задачей, important не попадает в интерфейс', (ctx) => {
    const changed = changedPublicFiles()
    if (changed === null) {
      // Нет базовой ветки для сравнения — честный пропуск вместо ложного падения.
      ctx.skip('нет ветки main/origin/main для сравнения диффа')
      return
    }
    expect(changed).toEqual([])
  })
})
