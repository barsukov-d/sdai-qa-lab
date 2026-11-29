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
