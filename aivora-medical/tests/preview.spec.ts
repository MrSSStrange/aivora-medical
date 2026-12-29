import { test, expect } from '@playwright/test'
test('Прототип • пациент, время и черновик', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(380)
    await page.screenshot({ path: 'screenshots/' + name + '.png' })
    console.log(
      name,
      await page.evaluate(() =>
        Array.from(document.querySelectorAll('.chat,.context,.workspace,.inbox,.dr-grid,.sc-scroll')).map(
          (e) => [e.className, e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight],
        ),
      ),
    )
  }
  await expect(page.locator('.offers')).toBeVisible()
  await shot('01-inbox')
  await page.setViewportSize({ width: 1280, height: 800 })
  await shot('13')
  await page.locator('.times button').first().click()
  await page.getByText('Подтвердить запись', { exact: false }).first().click()
  await button('В расписание').click()
  await expect(page.locator('.sc-selected')).toContainText('Анна Смирнова')
  await page.setViewportSize({ width: 1440, height: 900 })
  await shot('02-schedule')
  await page.reload()
  await expect(page.locator('.sc-selected')).toContainText('Анна Смирнова')
  await button('Смарт-протоколы').click()
  await button('Начать запись').click()
  await button('Показать весь диалог').click()
  await button('Сформировать протокол').click()
  await button('Принять').first().click()
  await shot('03-doctor')
  await button('Отклонить').first().click()
  await expect(page.locator('#dr-section-1')).toHaveValue('')
  await button('Сохранить черновик').click()
  await page.reload()
  await expect(page.locator('#dr-section-0')).toHaveValue(/головная/)
  await page.getByTitle('Сменить тему').click()
  await shot('04-dark')
  expect(errors).toEqual([])
})
