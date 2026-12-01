import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/shared/utils/siteUrl'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl()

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
