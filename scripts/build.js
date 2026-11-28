// «Сборка»: статическая часть складывается в dist/ — её и выкладывают на стенд.
import { cp, readFile, rm, writeFile } from 'node:fs/promises'
await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
// Правила заметок страница импортирует из src/notes.js — тот же файл, что у сервера.
await cp('src/notes.js', 'dist/src/notes.js')
// На стенде сервера нет: метка говорит странице сразу хранить заметки в браузере,
// не запрашивая /api/health (на статике он вернул бы 404 и ошибку в консоли).
const html = await readFile('dist/index.html', 'utf8')
await writeFile('dist/index.html', html.replace('<head>', '<head>\n<meta id="storage" name="storage" content="browser">'))
console.log('dist/ готов')
