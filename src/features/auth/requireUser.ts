import { cache } from 'react'
import { createClient } from '@/shared/supabase/server'
import type { User } from '@supabase/supabase-js'
import { getSessionProfile } from '@/features/auth/getSessionProfile'
import { SITE_ROLE } from '@/features/auth/roles'

export async function requireAuthenticatedUser(): Promise<{
  user: User | null
  error: string | null
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { user: null, error: '请先登录' }
  }

  return { user, error: null }
}

export async function requireSuperAdmin(): Promise<{
  user: User | null
  error: string | null
}> {
  const profile = await getSessionProfile()
  if (!profile) {
    return { user: null, error: '请先登录' }
  }
  if (profile.role !== SITE_ROLE.super_admin) {
    return { user: profile.user, error: '无权限' }
  }
  return { user: profile.user, error: null }
}

/**
 * 仅限 RSC 页面/layout 使用的缓存版本。
 *
 * Next 的 layout 与 page 会并行渲染，两边各调一次 requireSuperAdmin() 会重复
 * auth.getUser() + profiles 查询。React cache 的作用域是单次请求，正好用于合并这两次调用。
 *
 * 注意：Route Handler / Server Action 仍使用未缓存的 requireSuperAdmin()，
 * 避免把“请求级缓存”误当成跨请求缓存。
 */
export const requireSuperAdminPage = cache(requireSuperAdmin)
