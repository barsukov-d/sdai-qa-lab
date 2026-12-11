import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createApp } from '../../src/server.js'

// АКА-тесты задачи З-2 «Фильтр заметок в API»: каждый тест поднимает свой экземпляр сервера,
// чтобы число заметок было известно точно.
let server
let base
beforeEach(async () => {
  server = createApp({ apiKey: '' })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${server.address().port}`
})
afterEach(() => new Promise((ok) => server.close(ok)))

const send = (method, path, data) =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
const create = async (text) => {
  const r = await send('POST', '/api/notes', { text })
  expect(r.status).toBe(201)
  return r.json()
}
const markDone = async (id) => {
  const r = await send('PATCH', `/api/notes/${id}`, { done: true })
  expect(r.status).toBe(200)
}

describe('GET /api/notes: фильтр done', () => {
  it('[AC-1] done=true — код 200, выполненная заметка есть, у всех done === true', async () => {
    const done = await create('проверка фильтра')
    const open = await create('тест: невыполненная')
    await markDone(done.id)
    const r = await fetch(base + '/api/notes?done=true')
    expect(r.status).toBe(200)
    const list = await r.json()
    expect(Array.isArray(list)).toBe(true)
    expect(list.find((n) => n.id === done.id)).toMatchObject({ id: done.id, done: true })
    expect(list.some((n) => n.id === open.id)).toBe(false)
    expect(list.every((n) => n.done === true)).toBe(true)
  })

  it('[AC-2] done=false — код 200, выполненной заметки нет, у всех done === false', async () => {
    const done = await create('проверка фильтра')
    const open = await create('тест: невыполненная')
    await markDone(done.id)
    const r = await fetch(base + '/api/notes?done=false')
    expect(r.status).toBe(200)
    const list = await r.json()
    expect(Array.isArray(list)).toBe(true)
    expect(list.some((n) => n.id === done.id)).toBe(false)
    expect(list.some((n) => n.id === open.id)).toBe(true)
    expect(list.every((n) => n.done === false)).toBe(true)
  })

  it('[AC-3] без параметра done — код 200, обе заметки, число равно созданным', async () => {
    const done = await create('тест: выполненная')
    const open = await create('тест: невыполненная')
    await markDone(done.id)
    const r = await fetch(base + '/api/notes')
    expect(r.status).toBe(200)
    const list = await r.json()
    const ids = list.map((n) => n.id)
    expect(ids).toContain(done.id)
    expect(ids).toContain(open.id)
    expect(list).toHaveLength(2)
  })
})
