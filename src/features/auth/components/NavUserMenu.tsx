'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/shared/supabase/client'

interface NavUserMenuProps {
  email: string
  /** 访客（未登录）只显示「登录」入口，不渲染登出逻辑 */
  isGuest?: boolean
}

function truncateEmail(email: string, max = 20): string {
  if (email.length <= max) return email
  return `${email.slice(0, max - 3)}…`
}

/**
 * 访客与登录用户分成两个组件：hooks 只在登录态组件里调用，
 * 避免同一组件因 isGuest 变化导致 hooks 顺序不一致。
 */
export function NavUserMenu({ email, isGuest = false }: NavUserMenuProps) {
  if (isGuest) {
    return (
      <Link href="/login" className="sg-btn sg-btn--ghost">
        登录
      </Link>
    )
  }

  return <SignOutMenu email={email} />
}

function SignOutMenu({ email }: { email: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLogout = async () => {
    setLoading(true)
    setError(null)
    try {
      const supabase = createClient()
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setError(signOutError.message)
        return
      }
      router.replace('/login')
      router.refresh()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '登出失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="sg-nav-user">
      {email ? (
        <span className="sg-nav-user__email" title={email}>
          {truncateEmail(email)}
        </span>
      ) : null}
      <button
        type="button"
        className="sg-btn sg-btn--ghost sg-nav-user__logout"
        onClick={handleLogout}
        disabled={loading}
        aria-label="登出"
      >
        登出
      </button>
      {error ? (
        <span className="sg-kb-error sg-kb-error--inline" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  )
}
