import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readAllStyles } from '@/shared/styles/readAllStyles'

const source = readFileSync('src/features/admin/components/AdminShell.tsx', 'utf8')
const layoutSource = readFileSync('src/app/admin/layout.tsx', 'utf8')
const navigationSource = readFileSync('src/features/admin/navigation.ts', 'utf8')
const styles = readAllStyles()

describe('admin shell navigation', () => {
  it('uses Oxygen shell and controls while preserving navigation behavior', () => {
    for (const item of [
      "href: '/admin'",
      "href: '/admin/knowledge'",
      "href: '/admin/resources'",
      "href: '/admin/skills'",
      "href: '/admin/workflows'",
      "href: '/admin/settings'",
    ]) {
      expect(navigationSource).toContain(item)
    }
    expect(source).toContain('ADMIN_NAV_ITEMS')

    expect(source).toContain("from '@oxygen-design/patterns'")
    expect(source).toContain("from '@oxygen-design/ui'")
    expect(source).toContain('<AppShell')
    expect(source).toContain('<ConfigProvider')
    expect(source).toContain('<Button')
    expect(source).toContain('mobileNavigation')
    expect(source).toContain('admin_nav_order')
    expect(source).toContain('updateUser')
    expect(source).toContain('onDrop')
    expect(source).toContain('persistNavOrder')
    expect(source).toContain('Alt+ArrowUp Alt+ArrowDown')
    expect(source).toContain('data-dragging')
    expect(source).toContain('data-drag-over')
  })

  it('loads Oxygen styles and defines an admin layout adapter', () => {
    expect(layoutSource).toContain('@oxygen-design/ui/styles.css')
    expect(layoutSource).toContain('@oxygen-design/patterns/styles.css')
    expect(layoutSource).toContain('StatusMessage')
    expect(layoutSource).not.toContain('sg-admin-denied')
    expect(styles).toContain('.oxygen-admin-shell')
    expect(styles).toContain('.oxygen-admin-shell {\n  display: grid;\n}')
    expect(styles).toContain('.oxygen-admin-nav')
    expect(styles).toContain('.oxygen-admin-page')
  })
})
