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
    it('неверное значение done — 400 с причиной, называющей true/false', async () => {
      for (const q of ['?done=maybe', '?done=1', '?done=True', '?done=']) {
        const r = await fetch(appBase + '/api/notes' + q)
        expect(r.status).toBe(400)
        const body = await r.json()
        expect(body.error).toContain('true')
        expect(body.error).toContain('false')
      }
    })
  })
  describe('поиск q у GET /api/notes', () => {
    let app
    let appBase
    const get = (query) => fetch(appBase + '/api/notes' + query)
    beforeAll(async () => {
      app = createApp({ apiKey: '' })
      await new Promise((ok) => app.listen(0, '127.0.0.1', ok))
      appBase = `http://127.0.0.1:${app.address().port}`
    })
    afterAll(() => new Promise((ok) => app.close(ok)))
    const add = (text) => fetch(appBase + '/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json())

    it('q=МОЛ — только «Купить молоко», без учёта регистра; без q — обе заметки', async () => {
      const milk = await add('Купить молоко')
      const call = await add('Позвонить')
      const r = await get('?q=' + encodeURIComponent('МОЛ'))
      expect(r.status).toBe(200)
      const found = await r.json()
      expect(found).toHaveLength(1)
      expect(found[0]).toMatchObject({ id: milk.id, text: 'Купить молоко' })
      const all = await get('')
      expect(all.status).toBe(200)
      expect((await all.json()).map((n) => n.text)).toEqual([milk.text, call.text])
      expect((await (await get('?q=')).json())).toHaveLength(2)
    })
    it('q вместе с done — действуют оба условия', async () => {
      const bought = await add('Купить молоко')
      const cat = await add('Молоко для кота')
      await fetch(`${appBase}/api/notes/${bought.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ done: true }) })
      const doneR = await get('?q=' + encodeURIComponent('молоко') + '&done=true')
      expect(doneR.status).toBe(200)
      expect((await doneR.json()).map((n) => n.id)).toEqual([bought.id])
      const openR = await get('?q=' + encodeURIComponent('молоко') + '&done=false')
      expect(openR.status).toBe(200)
      const open = (await openR.json()).map((n) => n.id)
      expect(open).toContain(cat.id)
      expect(open).not.toContain(bought.id)
    })
    it('спецсимволы в q не ломают сервер', async () => {
      const r = await get('?q=' + encodeURIComponent('.*(['))
      expect(r.status).toBe(200)
      expect(await r.json()).toEqual([])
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
