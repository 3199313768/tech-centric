import type { MetadataRoute } from 'next'

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl()

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // 档案馆、工作台、后台仍是登录后可见，不进入搜索引擎索引
      disallow: ['/admin', '/knowledge', '/studio', '/api/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
