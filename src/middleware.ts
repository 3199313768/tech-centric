import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/shared/supabase/middleware'
import { isSafeNextPath } from '@/features/auth/roles'
import { isPublicPath } from '@/features/auth/publicPaths'
import { SITE_ROUTES } from '@/features/portfolio/site/routes'

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  // 公开路径清单见 src/features/auth/publicPaths.ts；清单之外默认要求登录
  const isPublic = isPublicPath(pathname)

  const { supabaseResponse, user } = await updateSession(request)

  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    const next = `${pathname}${search}`
    if (isSafeNextPath(next)) url.searchParams.set('next', next)
    return NextResponse.redirect(url)
  }

  if (user && pathname === '/login') {
    const next = request.nextUrl.searchParams.get('next')
    const url = request.nextUrl.clone()
    // role 在 middleware 不查 DB；管理员路径由目标页再拦
    url.pathname = isSafeNextPath(next) ? next : SITE_ROUTES.home
    url.search = ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|glb|gltf)$).*)',
  ],
}
