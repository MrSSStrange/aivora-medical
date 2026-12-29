import { test, expect, type Page, type Locator } from '@playwright/test'
import { doctors, initialVisits, patients, services } from '../src/model'
import { coverage } from '../src/business/store'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function amount(node: Locator) {
  return Number((await node.innerText()).replace(/[^0-9]/g, ''))
}
async function director(page: Page) {
  await page.getByTitle('Сменить роль').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Директор клиники/ })
    .click()
}
async function revenue(page: Page) {
  await page.getByTitle('Аналитика', { exact: true }).click()
  await button(page, 'Сегодня').click()
  return amount(page.locator('.biz-revenue'))
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  page.on('pageerror', (e) => {
    throw e
  })
  page.on('console', (e) => {
    if (e.type() === 'error') throw Error(e.text())
  })
  await page.goto('/')
})

test('Оплата и возврат влияют на выручку сети, состояние сохраняется', async ({ page }, info) => {
  await director(page)
  const before = await revenue(page)
  await button(page, 'Касса и финансы').click()
  const receipt = page.locator('.biz-receipt')
  const id = (await receipt.locator('h2').innerText()).trim().split(' ')[1]
  const price = await amount(receipt.locator('.biz-total b'))
  expect(price).toBeGreaterThan(0)
  await page.screenshot({ path: info.outputPath('finance.png') })
  await button(page, 'Провести оплату').click()
  await expect(receipt).toContainText('Оплачен')
  await page.reload()
  expect(await revenue(page)).toBe(before + price)
  await button(page, 'Касса и финансы').click()
  await button(page, 'Оплаты').click()
  await button(page, id).click()
  await button(page, 'Оформить возврат').click()
  await page.getByLabel('Причина возврата').fill('Отмена оплаты в демо')
  await receipt.getByRole('button', { name: /^Вернуть/ }).click()
  await expect(receipt).toContainText('Возвращён')
  expect(await revenue(page)).toBe(before)
})

test('Депозит, программа и перерасчёт зарплаты за услуги', async ({ page }) => {
  await button(page, 'Касса и финансы').click()
  await expect(button(page, 'Зарплата')).toHaveCount(0)
  await button(page, 'Депозиты').click()
  const account = page.locator('.biz-receipt')
  const previously = await amount(account.locator('h2'))
  await button(page, 'Пополнить депозит').click()
  expect(await amount(account.locator('h2'))).toBe(previously + 1000)
  await button(page, 'Лояльность').click()
  await page.getByLabel('Программа лояльности').selectOption('7')
  await director(page)
  await button(page, 'Касса и финансы').click()
  await button(page, 'Зарплата').click()
  const row = page.locator('.biz tbody tr').first()
  const paid = await amount(row.locator('td').nth(4))
  expect(await amount(row.locator('td').nth(6))).toBe(paid * 0.3)
  await page.getByLabel('Ставка, %').fill('40')
  await button(page, 'Пересчитать').click()
  expect(await amount(row.locator('td').nth(6))).toBe(paid * 0.4)
  await page.reload()
  await button(page, 'Зарплата').click()
  await expect(page.locator('.biz-history')).toContainText('30% → 40%')
  await button(page, 'Лояльность').click()
  await expect(page.getByLabel('Программа лояльности')).toHaveValue('7')
})

test('ДМС исключает пустые акты, пропущенные поля и дубли', async ({ page }, info) => {
  await button(page, 'ДМС').click()
  await expect(page.locator('.biz tbody tr')).toHaveCount(10)
  await button(page, 'Договоры ДМС').click()
  await expect(page.locator('.biz-table')).toContainText('АЛ-70000')
  await button(page, 'Гарантийные письма').click()
  await button(page, 'Добавить письмо').click()
  await expect(page.getByRole('alert')).toContainText('Укажите номер')
  await page.getByLabel('Номер письма').fill('ГП-9150')
  await button(page, 'Добавить письмо').click()
  await expect(page.locator('.biz-table')).toContainText('ГП-9150')
  await page.getByLabel('Номер письма').fill('гп 9150')
  await button(page, 'Добавить письмо').click()
  await expect(page.getByRole('alert')).toContainText('Дубликат')
  await page.screenshot({ path: info.outputPath('insurance.png') })
  await button(page, 'Акты и реестры').click()
  await button(page, 'Сформировать акт').click()
  await expect(page.getByRole('alert')).toContainText('хотя бы одну')
  const first = page.locator('.biz tbody tr').first()
  const invoice = await first.locator('label').innerText()
  await first.getByRole('checkbox').check()
  await button(page, 'Сформировать акт').click()
  await expect(page.locator('.biz tbody tr')).toHaveCount(1)
  const download = page.waitForEvent('download')
  await button(page, 'Реестр CSV').click()
  expect((await download).suggestedFilename()).toContain('А-1001.csv')
  await button(page, 'К услугам').click()
  await expect(page.locator('.biz-table')).not.toContainText(invoice)
})

test('Гарантийное письмо открывает оплату ДМС и связывает её с актом', async ({ page }) => {
  const index = initialVisits
    .filter((v) => v.status === 'Завершён')
    .findIndex(
      (v, i) =>
        i % 25 === 1 &&
        v.service !== undefined &&
        doctors[v.doctor].branch === 'Центральный' &&
        coverage(v.patient) !== undefined,
    )
  expect(index).toBeGreaterThan(-1)
  const visit = initialVisits.filter((v) => v.status === 'Завершён')[index]
  const company = coverage(visit.patient)!.company
  const id = 'С-' + (10001 + index)
  await button(page, 'ДМС').click()
  await button(page, 'Гарантийные письма').click()
  await page.getByLabel('Страховщик').selectOption(company)
  await page.getByLabel('Застрахованный').selectOption({ label: patients[visit.patient].name })
  await page.getByLabel('Номер письма').fill('ГП-8047')
  await page.getByRole('combobox', { name: 'Услуга' }).selectOption(String(visit.service))
  await button(page, 'Добавить письмо').click()
  await expect(page.locator('.biz-table')).toContainText('ГП-8047')
  await button(page, 'Касса и финансы').click()
  await page.getByRole('searchbox').fill(id)
  const receipt = page.locator('.biz-receipt')
  await expect(receipt).toContainText(services[visit.service!].name)
  await page.getByLabel('Способ оплаты').selectOption('ДМС')
  await button(page, 'Провести оплату').click()
  await expect(receipt).toContainText('ГП-8047')
  await button(page, 'ДМС').click()
  await button(page, 'Акты и реестры').click()
  await page.getByLabel('Страховщик').selectOption(company)
  await page.getByRole('checkbox', { name: id }).check()
  await button(page, 'Сформировать акт').click()
  await expect(page.locator('.biz-table')).toContainText('ГП-8047')
})

test('Аналитик показывает расчёт и строки для всех пяти тем', async ({ page }, info) => {
  await director(page)
  await page.getByTitle('Аналитика', { exact: true }).click()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.locator('.biz-plot svg').first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('analytics.png') })
  await button(page, '90 дней').click()
  await expect(page.locator('.biz-stats')).toContainText('Недостаточно истории')
  await button(page, '30 дней').click()
  await page.getByLabel('Вопрос аналитику').fill('Неподдерживаемый запрос')
  await button(page, 'Спросить').click()
  await expect(page.getByRole('alert')).toContainText('пять тем')
  for (const q of [
    'Почему снизилась выручка на этой неделе?',
    'У каких врачей больше всего отмен?',
    'Сколько пациентов не записались повторно?',
    'Сколько времени сэкономил ИИ-регистратор?',
    'Какие филиалы работают менее эффективно?',
  ]) {
    await page.getByLabel('Вопрос аналитику').fill(q)
    await button(page, 'Спросить').click()
    await expect(page.locator('.biz-answer')).toContainText('Факт')
    await expect(page.locator('.biz-answer table').first()).toBeVisible()
    if (q.includes('этой неделе')) {
      await expect(page.locator('.biz-tools')).toContainText('С начала недели')
      await page.getByText('Исходные счета', { exact: false }).click()
      await expect(page.locator('.biz-answer details table')).toBeVisible()
      await button(page, '7 дней').click()
    }
  }
  await page.getByTitle('Сменить тему').click()
  await page.screenshot({ path: info.outputPath('analytics-dark.png') })
  for (const title of ['Касса и финансы', 'ДМС', 'Аналитика']) {
    await page.getByTitle(title, { exact: true }).click()
    for (const width of [1280, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.locator('.biz').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    }
  }
})
