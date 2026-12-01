/**
 * 站点对外绝对地址（sitemap / robots 用）。
 *
 * 优先级：
 * 1. NEXT_PUBLIC_SITE_URL —— 自定义域名或显式配置
 * 2. VERCEL_PROJECT_PRODUCTION_URL / VERCEL_URL —— Vercel 自动注入的域名
 * 3. 本地开发默认 http://localhost:3000
 *
 * 注意：不要在客户端组件里调用；这些环境变量只有服务端可读。
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (explicit) {
    return explicit.replace(/\/+$/, '')
  }

  // 用 || 而不是 ??：CI/本地可能把变量显式设成空字符串
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
  if (vercelHost) {
    return `https://${vercelHost.replace(/\/+$/, '')}`
  }

  return 'http://localhost:3000'
}
