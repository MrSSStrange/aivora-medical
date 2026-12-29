import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
]) {
  test(
    'Размер рабочего пространства ' + width + '×' + height + ', ограничение движения',
    async ({ page }) => {
      const unexpected: string[] = []
      page.on('pageerror', (err) => unexpected.push(err.message))
      page.on('console', (m) => {
        if (m.type() === 'error') unexpected.push(m.text())
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height })
      await page.goto('/')
      await page.locator('.chat').waitFor()
      await page.evaluate(() => document.fonts.ready)
      for (const [section, selector] of [
        ['ИИ-регистратура', '.inbox'],
        ['Расписание', '.sc-page'],
        ['Пациенты', '.directory.full'],
        ['Смарт-протоколы', '.dr-grid'],
      ]) {
        await page.getByRole('button', { name: section, exact: true }).click()
        const current = page.locator(selector)
        await expect(current).toBeVisible()
        await expect(current).toHaveCSS('animation-name', 'none')
        const dimensions = await current.evaluate((el) => {
          const area = el.getBoundingClientRect()
          return [area.right <= innerWidth, area.bottom <= innerHeight, el.scrollWidth <= el.clientWidth + 1]
        })
        expect(dimensions).toEqual([true, true, true])
        if (section === 'ИИ-регистратура') {
          await expect(page.locator('.times button').first()).toBeInViewport()
          await expect(page.locator('.composer input')).toBeInViewport()
        }
      }
      expect(unexpected).toEqual([])
    },
  )
}
