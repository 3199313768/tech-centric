import { AccountSetupRequired } from '@/features/auth/components/AccountSetupRequired'
import { SiteShell } from '@/features/portfolio/components/shell/SiteShell'
import { getSessionState } from '@/features/auth/getSessionProfile'

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const state = await getSessionState()

  // 访客可浏览庭院公开内容；登录用户但资料未初始化时仍要求先完成账号设置
  if (state.kind === 'incomplete') {
    return <AccountSetupRequired email={state.email} />
  }

  const role = state.kind === 'ready' ? state.profile.role : null
  const email = state.kind === 'ready' ? (state.profile.user.email ?? '') : ''

  return (
    <SiteShell role={role} email={email}>
      {children}
    </SiteShell>
  )
}
