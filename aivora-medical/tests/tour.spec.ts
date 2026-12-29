import { test, expect } from '@playwright/test'
test('13 этапов, один пациент, реальный пересчёт, повторное открытие и выход', async ({ page }) => {
  const errors: string[] = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1') await route.continue()
    else {
      errors.push('Внешнее подключение ' + url.origin)
      await route.abort()
    }
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  const start = () => page.getByText('Демонстрация продукта', { exact: true }).click()
  const next = () => page.locator('.tourNext').click()
  const shot = async (name: string) => {
    await page.mouse.move(2, 2)
    await page.waitForTimeout(380)
    await page.screenshot({ path: 'screenshots/' + name + '.png' })
  }
  await start()
  for (let i = 0; i < 13; i++) {
    await expect(page.locator('.stage')).toHaveText(i + 1 + ' / 13')
    await expect(page.locator('.stageText')).toContainText('Анна Смирнова')
    if (i === 1) {
      await page.locator('.times button').first().click()
      await expect(page.locator('.times button').first()).toHaveAttribute('aria-pressed', 'true')
    }
    if (i === 2) await expect(page.locator('.sc-selected')).toContainText('Подтверждён')
    if (i === 3) await expect(page.locator('.sc-selected')).toContainText('Прибыл')
    if (i === 4) {
      await expect(page.locator('.ch-summary')).toBeVisible()
      await shot('05-chart')
    }
    if (i === 5) await expect(page.locator('.dr-transcript')).toBeVisible()
    if (i === 6) {
      await expect(page.locator('.dr-suggestion').first()).toBeVisible()
      await next()
      const review = page.getByRole('dialog', { name: 'Проверка протокола' })
      await expect(review.getByText('Подписать · демо')).toBeDisabled()
      for (const check of await review.getByRole('checkbox').all()) await check.check()
      await review.getByText('Подписать · демо').click()
      continue
    }
    if (i === 7) await expect(page.locator('.dr-editor')).toContainText('Подписан')
    if (i === 8) await expect(page.locator('.cl-plans')).toContainText('Повторный приём')
    if (i === 9) {
      await expect(page.locator('.cl-plans')).toContainText('Записан')
      await shot('06-plan')
    }
    if (i === 10) {
      await expect(page.locator('.biz-receipt')).toContainText('Оплачен')
      await shot('07-finance')
    }
    if (i === 11) {
      await expect(page.locator('.flow-log')).toContainText('Высокая оценка')
      await shot('08-flow')
    }
    if (i === 12) {
      await expect(page.locator('.biz-revenue').first()).toBeVisible()
      await expect(page.locator('.stageText')).toContainText('Прирост 3 200 ₽')
      await shot('09-analytics')
    }
    await next()
  }
  await expect(page.locator('.tourBar')).toHaveCount(0)
  await page.reload()
  const result = await page.evaluate(() => {
    const state = (key: string) => JSON.parse(localStorage.getItem('aivora:' + key)!).state
    const visits = state('workspace').visits.filter((v: any) => v.patient === 0)
    const note = state('clinical').records.find((r: any) => r.visitId === visits[1]?.id)
    const plan = state('clinical').plans.find((p: any) => p.source === note?.id)
    return [
      visits.length,
      note?.signed,
      plan?.visitId === visits[0].id,
      state('workspace').threads[0].rating,
      state('flows').runs[0].patient,
    ]
  })
  expect(result).toEqual([2, true, true, 5, 0])
  await start()
  await next()
  await page.getByTitle('Предыдущий этап').click()
  await page.getByTitle('Выйти из демонстрации').click()
  await expect(page.locator('.tourBar')).toHaveCount(0)
  expect(errors).toEqual([])
})
