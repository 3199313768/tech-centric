import { Suspense } from 'react'
import { AuthGardenShell } from '@/features/auth/components/AuthGardenShell'
import { ResetPasswordForm } from '@/features/auth/components/ResetPasswordForm'

export const metadata = {
  title: '设置新密码 · SpiritGarden',
  description: '设置 SpiritGarden 的新密码。',
}

function ResetPasswordFormFallback() {
  return (
    <div className="sg-login-form" aria-hidden>
      <div className="sg-login-form__skeleton" />
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <AuthGardenShell>
      <Suspense fallback={<ResetPasswordFormFallback />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthGardenShell>
  )
}
