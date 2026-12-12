import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err
  })
  await page.goto('./')
  await expect(page.locator('.stage')).toHaveCount(5)
})
test('cycle controls, hazards and expanded timing chart', async ({ page }) => {
  const cycle = page.getByRole('slider')
  await expect(cycle).toHaveValue('5')
  await expect(page.locator('.timing .current .block')).toHaveCount(5)
  await page.getByRole('button', { name: '上一周期' }).click()
  await expect(page.locator('.status')).toContainText('数据前递')
  await expect(page.locator('.bypass')).toHaveText('前递 x1')
  await page.locator('.stage').nth(2).click()
  await expect(page.getByRole('dialog')).toContainText('x1 = 20')
  await page.keyboard.press('Escape')
  await page.getByRole('switch').click()
  await expect(cycle).toHaveAttribute('max', '16')
  await page.getByRole('switch').click()
  await page.getByRole('button', { name: /示例程序/ }).click()
  await page.getByText('加载后使用', { exact: true }).click()
  await expect(cycle).toHaveValue('1')
  await page.getByTitle('跳至周期 4').click()
  await expect(page.locator('.stages')).toContainText('气泡')
  await page.getByTitle('放大时序图').click()
  await page.getByRole('dialog').getByTitle('跳至周期 5', { exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(cycle).toHaveValue('5')
  await page.getByTitle('重置', { exact: true }).click()
  await page.getByRole('button', { name: /播放速度/ }).click()
  await page.getByText('4×', { exact: true }).click()
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await expect(cycle).toHaveValue('11')
  await expect(page.getByText('重播')).toBeVisible()
})
test('editor syntax errors, register changes, navigation and theme', async ({ page }) => {
  await page.getByText('编辑指令').click()
  await page.locator('textarea').fill('ADDI x38,x0,-5')
  await expect(page.getByText('应用并重置')).toBeDisabled()
  await page.locator('textarea').fill('ADDI a0, zero, -5')
  await page.getByText('应用并重置').click()
  await page.getByTitle('跳至周期 5').click()
  await page.getByText('寄存器状态').click()
  await expect(page.locator('.changed')).toContainText('0xFFFFFFFB')
  await page.getByRole('button', { name: /显示格式/ }).click()
  await page.getByText('有符号十进制', { exact: true }).click()
  await expect(page.locator('.changed')).toContainText('-5')
  await page.getByText('返回模拟器').click()
  await expect(page.getByRole('slider')).toHaveValue('5')
  await page.getByRole('button', { name: '切换主题' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
test('quick reference, instruction dialog and round trip', async ({ page }) => {
  await page.getByText('指令速查').click()
  await expect(page.locator('button.ref-row')).toHaveCount(48)
  await page.getByRole('textbox').fill('立即数加法')
  await page.locator('button.ref-row').click()
  await expect(page.locator('dialog .fields code')).toHaveCount(5)
  await page.getByText('查看编解码').click()
  await expect(page.locator('.code-input')).toHaveValue('ADDI x1, x2, 8')
  await page.getByText('机器码转汇编').click()
  await page.locator('.code-input').fill('0xFFFFFFFF')
  await expect(page.locator('.error')).toBeVisible()
  await page.locator('.code-input').fill('0x003100B3')
  await expect(page.locator('.results')).toContainText('ADD x1, x2, x3')
  await page.getByText('单条模拟').click()
  await expect(page.locator('.ins').first()).toHaveText('ADD x1, x2, x3')
})
test('common viewports keep controls on screen', async ({ page }) => {
  for (const width of [320, 375, 390, 640, 768, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    for (const route of ['pipeline', 'instructions', 'codec', 'registers']) {
      await page.locator('nav a[href="#' + route + '"]').click()
      await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', '#' + route)
      expect(await page.evaluate(() => document.body.scrollWidth), route + ' ' + width).toBeLessThanOrEqual(
        width,
      )
      if (route === 'pipeline') {
        const sizes = await page
          .locator('.ins code')
          .evaluateAll((nodes) => nodes.map((n) => n.scrollWidth - n.clientWidth))
        expect(Math.max(...sizes), 'stage width at ' + width).toBeLessThanOrEqual(1)
      }
    }
  }
})
