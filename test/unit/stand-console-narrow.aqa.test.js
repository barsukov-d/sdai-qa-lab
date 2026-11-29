import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { cp, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// К-08: проверяем то, что реально уходит на стенд, — результат scripts/build.js.
// Сборку запускаем во временной копии проекта, чтобы не трогать рабочий dist/.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let work
let dist

const exists = async (p) => stat(p).then(() => true, () => false)
const attrs = (html, tag, attr) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*\\b${attr}="([^"]*)"`, 'gi'))].map((m) => m[1])
const isExternal = (u) => /^(data:|https?:|mailto:|#)/i.test(u)

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'k08-'))
  for (const d of ['public', 'src', 'scripts']) await cp(join(root, d), join(work, d), { recursive: true })
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: work, stdio: 'pipe' })
  dist = join(work, 'dist')
})
afterAll(async () => { if (work) await rm(work, { recursive: true, force: true }) })

describe('К-08 чистая консоль и узкий экран', () => {
  it('[AC-1] сборка стенда не ссылается на отсутствующие ресурсы (нет 404) и включает хранение в браузере', async () => {
    const html = await readFile(join(dist, 'index.html'), 'utf8')

    // Метка «хранить в браузере» — без неё страница идёт за /api/health и ловит 404.
    expect(html).toMatch(/<meta[^>]*id="storage"[^>]*content="browser"/)

    // Иконка объявлена явно — иначе браузер сам запросит /favicon.ico и получит 404.
    const icons = [...html.matchAll(/<link\b[^>]*rel="(?:shortcut )?icon"[^>]*>/gi)]
    expect(icons.length).toBeGreaterThan(0)

    // Все локальные ресурсы страницы относительные (стенд живёт в /sdai-qa-lab/) и есть в dist.
    const refs = [...attrs(html, 'link', 'href'), ...attrs(html, 'script', 'src'), ...attrs(html, 'img', 'src')]
    const queue = []
    for (const ref of refs) {
      if (isExternal(ref)) continue
      expect(ref.startsWith('/'), `корневой путь ${ref} на стенде даст 404`).toBe(false)
      const file = join(dist, ref.split(/[?#]/)[0])
      expect(await exists(file), `нет файла для ${ref}`).toBe(true)
      if (file.endsWith('.js')) queue.push(file)
    }
    expect(queue.length).toBeGreaterThan(0)

    // Модули, которые подтягивает страница, тоже должны лежать в dist.
    const seen = new Set()
    while (queue.length) {
      const file = queue.pop()
      if (seen.has(file)) continue
      seen.add(file)
      const code = await readFile(file, 'utf8')
      for (const m of code.matchAll(/\b(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const spec = m[1] ?? m[2]
        if (!spec.startsWith('.')) continue
        const target = resolve(dirname(file), spec)
        expect(await exists(target), `${file} импортирует отсутствующий ${spec}`).toBe(true)
        queue.push(target)
      }
    }
  })

  it('[AC-2] на 320 px поле «Текст заметки» и кнопка «Добавить» в одной строке без переноса и могут сжиматься', async () => {
    const html = await readFile(join(dist, 'index.html'), 'utf8')
    const css = await readFile(join(dist, 'style.css'), 'utf8')

    // Поле и кнопка — в одном контейнере-строке.
    const row = html.match(/<div class="([^"]+)">([\s\S]*?)<\/div>/g)?.find((b) => /id="text"/.test(b) && />\s*Добавить\s*</.test(b))
    expect(row, 'поле «Текст заметки» и кнопка «Добавить» должны быть в одном контейнере').toBeTruthy()
    const cls = row.match(/class="([^"]+)"/)[1].split(/\s+/)[0]

    const rules = (sel) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, s]) => s.split(',').some((x) => x.trim() === sel || x.trim().endsWith(` ${sel}`) || x.trim() === `.${cls} ${sel}`))
      .map(([, , body]) => body).join(';')

    const rowCss = rules(`.${cls}`)
    expect(rowCss).toMatch(/display:\s*flex/)
    // Перенос кнопки под поле запрещён.
    expect(rowCss).not.toMatch(/flex-wrap:\s*wrap/)

    // У поля ввода есть встроенная минимальная ширина: без min-width:0 строка вылезет за 320 px.
    const textCss = rules('#text')
    expect(textCss).toMatch(/min-width:\s*0/)
    // Ничто на странице не задаёт фиксированную ширину больше 320 px.
    for (const m of css.matchAll(/(?<![-\w])(?:min-)?width:\s*(\d+(?:\.\d+)?)px/g)) {
      expect(Number(m[1])).toBeLessThanOrEqual(320)
    }
  })
})
