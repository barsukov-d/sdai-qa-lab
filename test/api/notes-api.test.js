import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createApp } from '../../src/server.js'

let server
let base
beforeAll(async () => {
  server = createApp({ apiKey: process.env.NOTES_API_KEY ?? '' })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${server.address().port}`
})
afterAll(() => new Promise((ok) => server.close(ok)))

const post = (path, data) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })

describe('API заметок', () => {
  it('отвечает на проверку живости', async () => {
    expect(await (await fetch(base + '/api/health')).json()).toEqual({ ok: true })
  })
  it('созданную заметку можно прочитать по номеру', async () => {
    const created = await (await post('/api/notes', { text: 'позвонить', priority: 'high' })).json()
    const read = await (await fetch(`${base}/api/notes/${created.id}`)).json()
    expect(read).toMatchObject({ id: created.id, text: 'позвонить', priority: 'high' })
  })
  it('пустой текст — отказ 400 с причиной', async () => {
    const r = await post('/api/notes', { text: '' })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toContain('пустым')
  })
  describe('фильтр done у GET /api/notes', () => {
    let app
    let appBase
    let doneNote
    let openNote
    beforeAll(async () => {
      app = createApp({ apiKey: '' })
      await new Promise((ok) => app.listen(0, '127.0.0.1', ok))
      appBase = `http://127.0.0.1:${app.address().port}`
      const add = (text) => fetch(appBase + '/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json())
      doneNote = await add('проверка фильтра')
      openNote = await add('ещё не сделано')
      await fetch(`${appBase}/api/notes/${doneNote.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ done: true }) })
    })
    afterAll(() => new Promise((ok) => app.close(ok)))

    it('done=true — только выполненные, отмеченная заметка в ответе', async () => {
      const r = await fetch(appBase + '/api/notes?done=true')
      expect(r.status).toBe(200)
      const list = await r.json()
      expect(list.find((n) => n.id === doneNote.id)).toMatchObject({ id: doneNote.id, done: true })
      expect(list.every((n) => n.done === true)).toBe(true)
    })
    it('done=false — без выполненной заметки, невыполненная в ответе', async () => {
      const r = await fetch(appBase + '/api/notes?done=false')
      expect(r.status).toBe(200)
      const list = await r.json()
      expect(list.some((n) => n.id === doneNote.id)).toBe(false)
      expect(list.some((n) => n.id === openNote.id)).toBe(true)
      expect(list.every((n) => n.done === false)).toBe(true)
    })
    it('без параметра — все заметки, и выполненные, и невыполненные', async () => {
      const r = await fetch(appBase + '/api/notes')
      expect(r.status).toBe(200)
      const list = await r.json()
      expect(list.map((n) => n.id)).toEqual([doneNote.id, openNote.id])
    })
    it('другое значение done не ломает сервер', async () => {
      const r = await fetch(appBase + '/api/notes?done=yes')
      expect(r.status).toBe(200)
      expect(Array.isArray(await r.json())).toBe(true)
    })
  })
  it('выгрузка без ключа на сервере — 503', async () => {
    const closed = createApp({ apiKey: '' })
    await new Promise((ok) => closed.listen(0, '127.0.0.1', ok))
    const r = await fetch(`http://127.0.0.1:${closed.address().port}/api/export`)
    expect(r.status).toBe(503)
    await new Promise((ok) => closed.close(ok))
  })
})
