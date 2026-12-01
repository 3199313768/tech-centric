import { test, expect, type Page } from '@playwright/test'

async function expectPublicHome(page: Page) {
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: '欢迎来到我的数字庭院' })).toBeVisible()
}

test.describe('核心访客路径（无需登录）', () => {
  test('T1：未登录可直接浏览首页', async ({ page }) => {
    await page.goto('/')
    await expectPublicHome(page)
  })

  test('T2：未登录访问 /about 可见 mailto 联系方式', async ({ page }) => {
    await page.goto('/about')
    const mailLink = page.locator('.sg-about-hero-cta')
    await expect(mailLink).toHaveAttribute('href', /^mailto:/)
  })

  test('顶栏对访客展示 4 个公开 Tab，档案馆仅管理员可见', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    const navLinks = page.locator('.sg-nav-links')
    await expect(navLinks.getByRole('link', { name: '庭院' })).toBeVisible()
    await expect(navLinks.getByRole('link', { name: '归档' })).toBeVisible()
    await expect(navLinks.getByRole('link', { name: '草本集' })).toBeVisible()
    await expect(navLinks.getByRole('link', { name: '园主' })).toBeVisible()
    await expect(navLinks.getByRole('link', { name: '档案馆' })).toHaveCount(0)
  })

  test('桌面更多菜单可进入技能工坊', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    await page.getByRole('button', { name: '更多' }).click()
    await page.getByRole('menuitem', { name: '技能工坊' }).click()
    await expect(page).toHaveURL(/\/skills/)
  })

  test('未登录可打开庭院导引并看到欢迎插画', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: '打开庭院导引' }).click()
    await expect(page.getByTestId('rag-welcome-illustration')).toBeVisible()
  })

  test('档案馆仍要求登录', async ({ page }) => {
    await page.goto('/knowledge')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: '登录 SpiritGarden' })).toBeVisible()
  })

  test('sitemap 与 robots 可访问且不收录私有入口', async ({ request }) => {
    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.ok()).toBeTruthy()
    const sitemapText = await sitemap.text()
    expect(sitemapText).toContain('<urlset')
    expect(sitemapText).not.toContain('/knowledge/')

    const robots = await request.get('/robots.txt')
    expect(robots.ok()).toBeTruthy()
    const robotsText = await robots.text()
    expect(robotsText).toContain('Sitemap:')
    expect(robotsText).toContain('Disallow: /admin')
  })
})
