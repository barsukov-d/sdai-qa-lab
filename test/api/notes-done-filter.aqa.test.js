import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createApp } from '../../src/server.js'

describe('строгий query-параметр done у GET /api/notes', () => {
  let app
  let base
  let doneId
  let openId
  beforeAll(async () => {
    app = createApp({ apiKey: '' })
    await new Promise((ok) => app.listen(0, '127.0.0.1', ok))
    base = `http://127.0.0.1:${app.address().port}`
    const add = (text) => fetch(base + '/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json())
    const done = await add('проверка фильтра')
    doneId = done.id
    const open = await add('ещё не сделано')
    openId = open.id
    await fetch(`${base}/api/notes/${doneId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ done: true }) })
  })
  afterAll(() => new Promise((ok) => app.close(ok)))

  it('[AC-1] done=true — только выполненные, отмеченная заметка в ответе с done=true', async () => {
    const r = await fetch(base + '/api/notes?done=true')
    expect(r.status).toBe(200)
    const list = await r.json()
    expect(Array.isArray(list)).toBe(true)
    expect(list.find((n) => n.id === doneId)).toMatchObject({ id: doneId, done: true })
    expect(list.every((n) => n.done === true)).toBe(true)
    expect(list.some((n) => n.id === openId)).toBe(false)
  })

  it('[AC-2] done=false — без выполненной, невыполненная в ответе, у всех done===false', async () => {
    const r = await fetch(base + '/api/notes?done=false')
    expect(r.status).toBe(200)
    const list = await r.json()
    expect(list.some((n) => n.id === openId)).toBe(true)
    expect(list.some((n) => n.id === doneId)).toBe(false)
    expect(list.every((n) => n.done === false)).toBe(true)
  })

  it('[AC-3] без параметра done — все заметки в исходном порядке', async () => {
    const r = await fetch(base + '/api/notes')
    expect(r.status).toBe(200)
    const list = await r.json()
    const ids = list.map((n) => n.id)
    expect(ids).toContain(doneId)
    expect(ids).toContain(openId)
    expect(ids.indexOf(doneId)).toBeLessThan(ids.indexOf(openId))
  })

  it('[AC-4] неверное значение done — 400 с причиной true/false, не 200 и не 500', async () => {
    for (const q of ['?done=maybe', '?done=1', '?done=True', '?done=']) {
      const r = await fetch(base + '/api/notes' + q)
      expect(r.status).toBe(400)
      expect(r.status).not.toBe(200)
      expect(r.status).not.toBe(500)
      const body = await r.json()
      expect(typeof body.error).toBe('string')
      expect(body.error).toContain('true')
      expect(body.error).toContain('false')
    }
  })
})
