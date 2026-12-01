import { describe, expect, it } from 'vitest'
import { isPublicPath } from './publicPaths'

describe('isPublicPath', () => {
  it('公开庭院内容页与详情页', () => {
    expect(isPublicPath('/')).toBe(true)
    expect(isPublicPath('/about')).toBe(true)
    expect(isPublicPath('/projects')).toBe(true)
    expect(isPublicPath('/projects/tech-centric')).toBe(true)
    expect(isPublicPath('/vibe/2026-01')).toBe(true)
    expect(isPublicPath('/skills')).toBe(true)
    expect(isPublicPath('/resources')).toBe(true)
    expect(isPublicPath('/showcase')).toBe(true)
    expect(isPublicPath('/search')).toBe(true)
    expect(isPublicPath('/changelog')).toBe(true)
    expect(isPublicPath('/stats')).toBe(true)
  })

  it('公开 SEO 与登录相关路径', () => {
    expect(isPublicPath('/robots.txt')).toBe(true)
    expect(isPublicPath('/sitemap.xml')).toBe(true)
    expect(isPublicPath('/login')).toBe(true)
    expect(isPublicPath('/forgot-password')).toBe(true)
    expect(isPublicPath('/reset-password')).toBe(true)
    expect(isPublicPath('/auth/callback')).toBe(true)
  })

  it('公开助手 API', () => {
    expect(isPublicPath('/api/rag/chat')).toBe(true)
    expect(isPublicPath('/api/rag/feedback')).toBe(true)
  })

  it('档案库、工作台、后台与管理 API 保持私有', () => {
    expect(isPublicPath('/knowledge')).toBe(false)
    expect(isPublicPath('/knowledge/abc')).toBe(false)
    expect(isPublicPath('/studio')).toBe(false)
    expect(isPublicPath('/admin')).toBe(false)
    expect(isPublicPath('/admin/workflows')).toBe(false)
    expect(isPublicPath('/api/admin/workflows/execute')).toBe(false)
    expect(isPublicPath('/api/resources/explore')).toBe(false)
    expect(isPublicPath('/api/rag/reindex')).toBe(false)
  })

  it('前缀按路径段匹配，不做子串匹配', () => {
    expect(isPublicPath('/projects-archive')).toBe(false)
    expect(isPublicPath('/vibes')).toBe(false)
    expect(isPublicPath('/login-attempts')).toBe(false)
  })

  it('容忍末尾斜杠', () => {
    expect(isPublicPath('/about/')).toBe(true)
    expect(isPublicPath('/projects/tech-centric/')).toBe(true)
    expect(isPublicPath('/admin/')).toBe(false)
  })
})
