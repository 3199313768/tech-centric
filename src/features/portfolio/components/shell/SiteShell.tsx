'use client'

import { usePathname } from 'next/navigation'
import { Navigation } from '@/features/portfolio/components/shell/Navigation'
import { SpiritAtmosphereShell } from '@/shared/ui/spirit/shell/SpiritAtmosphereShell'
import type { SiteRole } from '@/features/auth/roles'
import { SITE_ROUTES } from '@/features/portfolio/site/routes'

interface SiteShellProps {
  children: React.ReactNode
  role: SiteRole | null
  email: string
}

export function SiteShell({ children, role, email }: SiteShellProps) {
  const pathname = usePathname()
  const isHome = pathname === SITE_ROUTES.home

  return (
    <SpiritAtmosphereShell
      variant={isHome ? 'home' : 'default'}
      nav={<Navigation transparent={isHome} role={role} email={email} />}
    >
      {children}
    </SpiritAtmosphereShell>
  )
}
