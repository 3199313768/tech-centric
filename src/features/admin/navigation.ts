/**
 * 后台导航的唯一来源。
 *
 * 侧栏顺序、页面标题、后续权限/埋点都从这里取，避免“导航叫资源管理、页面标题叫资源”
 * 这类同一业务对象多个名字的问题。图标属于展示层，留在 AdminShell 内映射。
 */
export const ADMIN_NAV_ITEMS = [
  { href: '/admin', label: '仪表盘' },
  { href: '/admin/knowledge', label: '知识库' },
  { href: '/admin/resources', label: '资源管理' },
  { href: '/admin/skills', label: '技能管理' },
  { href: '/admin/workflows', label: '流程工作台' },
  { href: '/admin/settings', label: '系统设置' },
] as const

export type AdminNavItem = (typeof ADMIN_NAV_ITEMS)[number]
export type AdminNavHref = AdminNavItem['href']

export function getAdminNavLabel(href: AdminNavHref): string {
  return ADMIN_NAV_ITEMS.find((item) => item.href === href)?.label ?? href
}
