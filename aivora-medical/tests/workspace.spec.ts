import { test, expect, type Page } from '@playwright/test'
import { branches, patients, doctors, initialVisits, services, specialties, conflict } from '../src/model'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function changeRole(page: Page, name: string) {
  await page.getByTitle('Сменить роль').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click()
  await expect(page.locator('.user')).toContainText(name)
  await expect(page.locator('h1')).toHaveText('Главная')
}
async function shot(page: Page, name: string) {
  await page.mouse.move(3, 3)
  await page.waitForTimeout(330)
  await page.screenshot({ path: 'screenshots/' + name + '.png' })
}

test('Сеть, каталог и отсутствие конфликтов в начальном расписании', () => {
  expect([branches.length, patients.length, doctors.length, specialties.length, services.length]).toEqual([
    3, 500, 30, 15, 300,
  ])
  expect(initialVisits.length).toBeGreaterThanOrEqual(3000)
  expect(new Set(initialVisits.map((v) => v.id)).size).toBe(initialVisits.length)
  const errors = initialVisits.filter(
    (v) => v.status !== 'Отменён' && conflict(initialVisits, v, v.duration, v.patient, v.id),
  )
  expect(errors).toEqual([])
  console.log('Записей в расписании', initialVisits.length)
})

test('Все переходы и роли в рабочем пространстве', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  await page.setViewportSize({ width: 1280, height: 800 })
  await changeRole(page, 'Врач')
  await expect(page.getByTitle('Касса и финансы')).toHaveCount(0)
  await changeRole(page, 'Главный врач')
  await expect(page.getByTitle('ИИ-центр')).toBeVisible()
  await changeRole(page, 'Администратор')
  await expect(page.getByTitle('ИИ-центр')).toHaveCount(0)
  await changeRole(page, 'Директор клиники')
  await shot(page, '10-director')
  const seen = new Set<string>()
  for (const name of await page.locator('.mainNav button').allTextContents()) {
    await page.locator('.mainNav').getByRole('button', { name, exact: true }).click()
    await expect(page.locator('.workspace> :nth-child(2)')).toBeVisible()
    await expect(page.locator('h1')).toHaveText(name === 'Медкарта' ? 'Электронная медицинская карта' : name)
    seen.add(name)
    if (name === 'Смарт-протоколы') {
      await page.getByTitle('Конструктор шаблонов').click()
      await expect(page.locator('h1')).toHaveText('Конструктор протоколов')
    }
    const overflow = await page.evaluate(
      () => document.body.scrollWidth > innerWidth || document.body.scrollHeight > innerHeight,
    )
    expect(overflow, name).toBeFalsy()
  }
  expect(seen.size).toBe(16)
  await page.getByTitle('Настройки').click()
  await expect(page.locator('h1')).toHaveText('Настройки')
  await expect(page.getByText('Прайс-лист · 300')).toBeVisible()
  await page.getByTitle('Быстрые действия').click()
  await page.getByRole('dialog').getByText('ИИ-регистратура').click()
  await expect(page.locator('.inbox')).toBeVisible()
  await page.getByTitle('Сменить тему').click()
  await page.reload()
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'dark')
  await shot(page, '11-desk-dark')
  expect(errors).toEqual([])
})

test('ИИ-центр меняет доступ регистратора и сохраняет модель и инструкции', async ({ page }) => {
  await page.goto('/')
  await changeRole(page, 'Директор клиники')
  await page.getByTitle('ИИ-центр').click()
  await expect(page.locator('.agentNav button')).toHaveCount(8)
  await shot(page, '12-agents')
  await btn(page, 'Настройки агента').click()
  await page.getByLabel('Модель симуляции').selectOption({ index: 1 })
  await page.getByLabel('Инструкции для агента').fill('Сначала проверять расписание')
  await page.getByRole('checkbox', { name: 'Расписание' }).uncheck()
  await btn(page, 'Сохранить настройки').click()
  await page.reload()
  await btn(page, 'Настройки агента').click()
  await expect(page.getByLabel('Инструкции для агента')).toHaveValue('Сначала проверять расписание')
  await page.getByTitle('ИИ-регистратура').click()
  await expect(page.locator('.conversation')).toContainText('доступ ИИ к расписанию ограничен', {
    ignoreCase: true,
  })
  await page.getByTitle('ИИ-центр').click()
  await page.getByRole('switch').click()
  await page.getByTitle('ИИ-регистратура').click()
  await expect(page.getByLabel('Режим диалога')).toHaveValue('2')
})
test('Конструктор по тексту, редактирование и условные ветви в тестовом запуске', async ({ page }) => {
  await page.goto('/')
  await page.getByTitle('Автоматизация').click()
  await expect(page.getByLabel('Сценарий').locator('option')).toHaveCount(15)
  await btn(page, 'Создать с ИИ').click()
  await btn(page, 'Создать схему').click()
  await expect(page.locator('.flowCanvas')).toContainText('SMS')
  await page.getByLabel('Название сценария').fill('Напоминание о записи')
  await page.getByLabel('Новый блок').selectOption('8')
  await btn(page, 'Добавить').click()
  await expect(page.locator('.flowCanvas')).toContainText('Вызов API')
  await page.getByTitle('Убрать блок').click()
  await page.getByLabel('Ответ пациента', { exact: true }).selectOption('Перенос')
  await btn(page, 'Тестовый запуск').click()
  await expect(page.locator('.runDone')).toBeVisible({ timeout: 8000 })
  await expect(page.locator('.flow-log')).toContainText('Тестовая задача')
  await expect(page.locator('.flow-log')).toContainText('Пропуск')
  await page.reload()
  await expect(page.getByLabel('Название сценария')).toHaveValue('Напоминание о записи')
  await expect(page.locator('.flow-log')).toContainText('Тестовая задача')
})

test('История браузера и контроль объёма демоданных', async ({ page }) => {
  await page.goto('/')
  await page.getByTitle('Расписание').click()
  await expect(page).toHaveURL(/#\/schedule/)
  await page.getByTitle('Пациенты').click()
  await page.goBack()
  await expect(page.locator('.sc-page')).toBeVisible()
  await page.goForward()
  await expect(page.locator('.directory.full')).toBeVisible()
  await page.getByTitle('Сбросить демоданные').click()
  await btn(page, 'Сбросить').click()
  await expect(page.locator('.inbox')).toBeVisible()
  const counts = await page.evaluate(() => {
    const state = (key: string) => JSON.parse(localStorage.getItem('aivora:' + key)!).state
    return {
      диалоги: state('workspace').threads.length,
      визиты: state('workspace').visits.length,
      протоколы: state('clinical').records.length,
      планы: state('clinical').plans.length,
      сценарии: state('flows').flows.length,
      агенты: state('agents').agents.length,
      символы: Object.keys(localStorage)
        .filter((k) => k.startsWith('aivora:'))
        .reduce((n, k) => n + localStorage.getItem(k)!.length, 0),
    }
  })
  console.log(counts)
  expect(counts.диалоги).toBeGreaterThanOrEqual(100)
  expect(counts.протоколы).toBeGreaterThanOrEqual(100)
  expect(counts.планы).toBeGreaterThanOrEqual(50)
  expect(counts.сценарии).toBeGreaterThanOrEqual(15)
  expect(counts.агенты).toEqual(8)
})
