import { NextResponse, type NextRequest } from 'next/server'

// Paths accessibles SANS session Firebase
// Utiliser des préfixes exacts (pas '/') pour éviter que startsWith('/') matche tout
const PUBLIC_PREFIXES = [
  '/auth/',
  '/signup',
  '/_next',
  '/favicon.ico',
  // API protégées par leur propre secret
  '/api/saas/bootstrap-saas-admin',
  '/api/saas/migrate-existing-data',
  '/api/saas/submit-request',
  '/api/saas/handle-request',
  '/api/notifications',
  '/api/cron',
]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // La racine '/' est toujours publique (landing page)
  if (pathname === '/') return NextResponse.next()

  const isPublic = PUBLIC_PREFIXES.some(p => pathname.startsWith(p))
  const session  = request.cookies.get('firebase-session')?.value

  // Pas de session → redirect vers login (sauf pages publiques)
  if (!session && !isPublic) {
    const loginUrl = new URL('/auth/login', request.url)
    return NextResponse.redirect(loginUrl)
  }

  // Connecté → on le laisse aller où il veut (le client gère /auth/ redirect)
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
