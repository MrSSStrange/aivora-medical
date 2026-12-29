import { expect, test, type Page } from '@playwright/test'
import { doctors, patients } from '../src/model'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const send = async (page: Page, text: string) => {
  const box = page.getByLabel('Сообщение', { exact: true })
  await box.fill(text)
  await box.press('Enter')
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.offers')).toBeVisible()
})

test('Цена услуги, проверка сотрудником, подтверждение и отмена через диалог', async ({ page }) => {
  await send(page, 'Сколько стоит первичный приём кардиолога?')
  await expect(page.locator('.bubble.ai').last()).toContainText(/Первичный приём кардиолога.*3\s500/)
  await page.getByLabel('Режим диалога').selectOption('1')
  await send(page, 'Запишите к неврологу завтра после 17 часов в центре')
  await expect(page.locator('.rc-prompt')).toContainText('Предложенный ответ')
  await expect(page.locator('.offers')).toHaveCount(0)
  await btn(page, 'Одобрить ответ').click()
  await page.locator('.offer').first().getByRole('button', { name: '17:30' }).click()
  await page.getByRole('button', { name: /Подтвердить сотрудником/ }).click()
  await expect(page.locator('.bookingDone')).toContainText('17:30')
  await page.getByLabel('Режим диалога').selectOption('0')
  await send(page, 'Перенесите запись на завтра после 18 часов')
  await page.locator('.offer').nth(1).getByRole('button', { name: '18:30' }).click()
  await page.getByRole('button', { name: /Подтвердить перенос/ }).click()
  await expect(page.locator('.bookingDone')).toContainText(doctors[1].name)
  await btn(page, 'В расписание').click()
  await expect(page.locator('.sc-selected')).toContainText('18:30')
  await expect(btn(page, 'Записать на 17:30, ' + doctors[0].name)).toBeVisible()
  await btn(page, 'ИИ-регистратура').click()
  await send(page, 'Отмените запись пожалуйста')
  await btn(page, 'Подтвердить отмену').click()
  await expect(page.locator('.bubble.ai').last()).toContainText('Запись отменена')
  await btn(page, 'Резюме диалога').click()
  await expect(page.locator('.rc-summary p')).toContainText('Запись отменена')
  await btn(page, 'Расписание').click()
  await expect(page.locator('.sc-visit').filter({ hasText: patients[0].name })).toHaveCount(0)
})

test('Перетаскивание, правки, группировка, неделя и месяц', async ({ page }) => {
  await btn(page, 'Расписание').click()
  await btn(page, 'Записать на 17:30, ' + doctors[0].name).click()
  await btn(page, 'Создать запись').click()
  const visit = page.locator('.sc-selected')
  await visit.dragTo(btn(page, 'Записать на 18:00, ' + doctors[1].name))
  await expect(visit).toHaveAttribute('title', /Андрей Волков · 18:00/)
  await visit.click()
  await page.locator('.vf-history summary').click()
  await expect(page.locator('.vf-history')).toContainText('17:30')
  await expect(page.locator('.vf-history')).toContainText('18:00')
  await page.keyboard.press('Escape')
  const select = page.getByLabel('Группировка')
  await select.selectOption('По кабинетам')
  await expect(page.locator('.sc-doctor').first()).toContainText('Кабинет 201')
  await select.selectOption('По филиалам')
  await expect(page.locator('.sc-branches .sc-dateLabel')).toHaveCount(3)
  await btn(page, 'Неделя').click()
  await expect(page.locator('.sc-week .sc-dateLabel')).toHaveCount(7)
  await btn(page, 'Месяц').click()
  await expect(page.locator('.sc-month button').count()).resolves.toBeGreaterThanOrEqual(28)
  await page.locator('.sc-month button[aria-current]').click()
  await expect(visit).toBeVisible()
  await btn(page, 'Загрузка').click()
  await expect(page.locator('.sc-side .sc-stat')).toHaveCount(10)
  await btn(page, 'Найти окно').click()
  await page.locator('.sc-options select').last().selectOption('60')
  await page.locator('.sc-side .listRow').first().click()
  await expect(page.getByRole('dialog').getByLabel('Длительность')).toHaveValue('60')
  await expect(btn(page, 'Создать запись')).toBeEnabled()
})

test('Лист ожидания из диалога и запись на предложенное окно', async ({ page }) => {
  await btn(page, 'В лист ожидания').click()
  await expect(page.locator('.bubble.ai').last()).toContainText('лист ожидания')
  await btn(page, 'Расписание').click()
  const list = page.getByRole('button', { name: /Лист ожидания/ })
  await list.click()
  const match = page.locator('.sc-wait').filter({ hasText: patients[0].name })
  await match.getByRole('button', { name: /17:30/ }).click()
  await btn(page, 'Создать запись').click()
  await expect(page.locator('.sc-selected')).toContainText(patients[0].name)
  await list.click()
  await expect(match).toHaveCount(0)
  await btn(page, 'ИИ-регистратура').click()
  await expect(page.locator('.bookingDone')).toContainText('17:30')
})

test('Проверка занятости повторно при подтверждении ранее выбранного окна', async ({ page }) => {
  await page.locator('.times button').first().click()
  await btn(page, 'Новая запись').click()
  await btn(page, 'Создать запись').click()
  await btn(page, 'ИИ-регистратура').click()
  await page.getByRole('button', { name: /Подтвердить запись/ }).click()
  await expect(page.locator('.bubble.ai').last()).toContainText('Время занято')
  await expect(page.locator('.offer').first().locator('.times button').first()).toHaveText('18:00')
  await btn(page, 'Расписание').click()
  await expect(page.locator('.sc-visit').filter({ hasText: patients[0].name })).toHaveCount(1)
})

test('Десять врачей, шкала времени и статусы на экране ноутбука', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('compact-inbox.png'), animations: 'disabled' })
  await page.locator('.times button').first().click()
  await page.getByRole('button', { name: /Подтвердить запись/ }).click()
  await btn(page, 'В расписание').click()
  await expect(page.locator('.sc-doctor')).toHaveCount(10)
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.sc-selected').scrollIntoViewIfNeeded()
    await expect(page.locator('.sc-selected')).toBeInViewport()
    const viewport = await page.evaluate(() => {
      const area = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const cells = Array.from(document.querySelectorAll('.sc-visit'))
      return {
        aligned: Math.abs(area('.sc-scale').top - area('.sc-column').top) < 1,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        clippedStatus: cells.some(
          (card) =>
            card.querySelector('.sc-status')!.clientWidth < card.querySelector('.sc-status')!.scrollWidth - 1,
        ),
        belowHeader: area('.sc-selected').top >= area('.sc-header').bottom,
      }
    })
    await page.screenshot({ path: info.outputPath('schedule-' + width + '.png'), animations: 'disabled' })
    expect.soft(viewport).toEqual({ aligned: true, overflow: false, clippedStatus: false, belowHeader: true })
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.sc-scroll').evaluate((el) => {
    el.scrollLeft = el.scrollWidth
  })
  await page.screenshot({ path: info.outputPath('last-cols.png'), animations: 'disabled' })
  await expect(page.locator('.sc-scale')).toBeInViewport()
})

test('Проверка всех исходных приёмов на пересечения и отсутствие врача', async () => {
  const { initialVisits, conflict } = await import('../src/model')
  const seen = new Set<string>()
  const issues: string[] = []
  for (const visit of initialVisits) {
    if (seen.has(visit.id)) issues.push(visit.id + ' · дубликат')
    seen.add(visit.id)
    if (visit.status === 'Отменён') continue
    const issue = conflict(initialVisits, visit, visit.duration, visit.patient, visit.id)
    if (issue) issues.push(visit.id + ' · ' + issue)
  }
  expect(initialVisits.length).toBeGreaterThanOrEqual(3000)
  expect(issues).toEqual([])
})

test('Поиск по услуге, другой филиал, врач и текстовое подтверждение', async ({ page }) => {
  await send(page, 'Сколько стоит УЗИ сосудов шеи?')
  await expect(page.locator('.bubble.ai').last()).toContainText('УЗИ сосудов шеи —')
  await send(page, 'Запишите к Морозовой завтра с 18:00 до 19:00')
  await expect(page.locator('.offer')).toHaveCount(1)
  await expect(page.locator('.times button')).toHaveText(['18:00', '18:30'])
  await page.locator('.times button').last().click()
  await send(page, 'Да, подтверждаю')
  await expect(page.locator('.bookingDone')).toContainText('18:30')
  await send(page, 'Теперь хочу записаться к терапевту послезавтра в северном филиале')
  await expect(page.locator('.requestData')).toContainText('Северный')
  await expect(page.locator('.requestData')).toContainText('Терапевт')
})
