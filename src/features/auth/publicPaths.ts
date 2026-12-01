/**
 * 未登录访客可访问的站点路径（默认拒绝：不在清单内的路径都要求登录）。
 *
 * 公开范围：
 * - 庭院内容页：/、/about、/projects、/skills、/vibe、/resources、/showcase、/search、/changelog、/stats
 * - SEO：/robots.txt、/sitemap.xml
 * - 登录相关：/login、/forgot-password、/reset-password、/auth/*
 * - 公开 RAG 助手：/api/rag/chat、/api/rag/feedback
 *
 * 保持私有：/admin、/knowledge、/studio、/api/admin/*、/api/resources/*。
 * 新增公开页面时，必须同步在这里登记，否则访客会被重定向到登录页。
 */

const PUBLIC_PATHS = new Set([
  '/',
  '/about',
  '/projects',
  '/skills',
  '/vibe',
  '/resources',
  '/showcase',
  '/search',
  '/changelog',
  '/stats',
  '/robots.txt',
  '/sitemap.xml',
])

const PUBLIC_PREFIXES = [
  '/login',
  '/forgot-password',
  '/reset-password',
  '/auth',
  '/projects',
  '/vibe',
  '/api/rag/chat',
  '/api/rag/feedback',
]

/** 去掉末尾斜杠（根路径除外），让 /about/ 与 /about 等价 */
function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '')
  }
  return pathname
}

export function isPublicPath(pathname: string): boolean {
  const normalized = normalizePath(pathname)

  if (PUBLIC_PATHS.has(normalized)) return true

  return PUBLIC_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  )
}
