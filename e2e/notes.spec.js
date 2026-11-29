import { test, expect } from '@playwright/test'

test('заметка появляется в списке после «Добавить»', async ({ page }) => {
  await page.goto('./')
  const text = `проверка ${Date.now()}`
  await page.getByLabel('Текст заметки').fill(text)
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.getByRole('list', { name: 'Список заметок' })).toContainText(text)
})

test('пустая заметка не добавляется, причина видна', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.getByRole('alert')).toHaveText('Текст заметки не может быть пустым')
})

test('на 320 px поле и «Добавить» в одной строке, горизонтальной прокрутки нет', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./')
  const field = await page.getByLabel('Текст заметки').boundingBox()
  const button = await page.getByRole('button', { name: 'Добавить' }).boundingBox()
  expect(field.y < button.y + button.height && button.y < field.y + field.height).toBe(true)
  // Кнопка не уже своего содержимого: подпись «Добавить» не обрезается.
  const [scroll, client] = await page.getByRole('button', { name: 'Добавить' }).evaluate((b) => [b.scrollWidth, b.clientWidth])
  expect(scroll).toBeLessThanOrEqual(client)
  await expect(page.getByLabel('Важность')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('у поля «Текст заметки» подсказка «Что нужно сделать?», после «Добавить» поле пустое', async ({ page }) => {
  await page.goto('./')
  const field = page.getByLabel('Текст заметки')
  await expect(field).toHaveValue('')
  await expect(field).toHaveAttribute('placeholder', 'Что нужно сделать?')
  await field.fill('Купить хлеб')
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.getByRole('list', { name: 'Список заметок' })).toContainText('Купить хлеб')
  await expect(field).toHaveValue('')
  await expect(field).toHaveAttribute('placeholder', 'Что нужно сделать?')
})

test('поиск без совпадений: «Ничего не найдено» под полем «Найти», после очистки строка исчезает', async ({ page }) => {
  await page.goto('./')
  const tag = Date.now()
  const milk = `Купить молоко ${tag}`
  const mom = `Позвонить маме ${tag}`
  for (const text of [milk, mom]) {
    await page.getByLabel('Текст заметки').fill(text)
    await page.getByRole('button', { name: 'Добавить' }).click()
    await expect(page.getByRole('list', { name: 'Список заметок' })).toContainText(text)
  }
  const list = page.getByRole('list', { name: 'Список заметок' })
  const search = page.getByLabel('Найти')
  const noResults = page.getByText('Ничего не найдено', { exact: true })

  // Поле пустое сразу после открытия — строки нет.
  await expect(search).toHaveValue('')
  await expect(noResults).toBeHidden()

  // Есть совпадение — строки нет.
  await search.fill(`молоко ${tag}`)
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText(milk)
  await expect(noResults).toBeHidden()

  // Нет совпадений — строка видна сразу под полем «Найти», список пуст.
  await search.fill(`zzz ${tag}`)
  await expect(noResults).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(0)
  const field = await search.boundingBox()
  const line = await noResults.boundingBox()
  const listBox = await list.boundingBox()
  expect(line.y).toBeGreaterThanOrEqual(field.y + field.height)
  expect(line.y).toBeLessThanOrEqual(listBox.y)

  // Совпадение без учёта регистра — строка снова исчезла.
  await search.fill(`МАМЕ ${tag}`)
  await expect(list).toContainText(mom)
  await expect(noResults).toBeHidden()

  // Очистка поля после запроса без совпадений — строки нет, видны обе заметки.
  await search.fill('zzz')
  await expect(noResults).toBeVisible()
  await search.fill('')
  await expect(noResults).toBeHidden()
  await expect(list).toContainText(milk)
  await expect(list).toContainText(mom)
})
