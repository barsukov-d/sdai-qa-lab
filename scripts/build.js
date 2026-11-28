// «Сборка»: статическая часть складывается в dist/ — её и выкладывают на стенд.
import { cp, rm } from 'node:fs/promises'
await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
// Правила заметок страница импортирует из src/notes.js — тот же файл, что у сервера.
await cp('src/notes.js', 'dist/src/notes.js')
console.log('dist/ готов')
