import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSiteUrl } from './siteUrl'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getSiteUrl', () => {
  it('优先使用 NEXT_PUBLIC_SITE_URL 并去掉末尾斜杠', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.com/')
    expect(getSiteUrl()).toBe('https://example.com')
  })

  it('未配置时回退到 Vercel 生产域名', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'tech-centric.vercel.app')
    expect(getSiteUrl()).toBe('https://tech-centric.vercel.app')
  })

  it('缺少生产域名时回退到部署域名', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '')
    vi.stubEnv('VERCEL_URL', 'tech-centric-abc.vercel.app')
    expect(getSiteUrl()).toBe('https://tech-centric-abc.vercel.app')
  })

  it('本地开发回退到 localhost', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '')
    vi.stubEnv('VERCEL_URL', '')
    expect(getSiteUrl()).toBe('http://localhost:3000')
  })
})
