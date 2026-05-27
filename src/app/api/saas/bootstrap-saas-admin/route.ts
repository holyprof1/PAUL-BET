import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/bootstrap-saas-admin
 * One-time endpoint to create the first Magnet Technology SaaS admin.
 * Protected by a bootstrap secret (BOOTSTRAP_SECRET env var).
 * Disable this route in production once the first admin is created.
 */
export async function POST(request: NextRequest) {
  try {
    const secret = request.headers.get('x-bootstrap-secret')
    const expectedSecret = process.env.BOOTSTRAP_SECRET

    if (!expectedSecret) {
      return NextResponse.json(
        { error: 'BOOTSTRAP_SECRET non configuré — endpoint désactivé' },
        { status: 503 }
      )
    }

    if (secret !== expectedSecret) {
      return NextResponse.json({ error: 'Secret invalide' }, { status: 401 })
    }

    const { email, password, full_name } = await request.json()
    if (!email || !password || !full_name) {
      return NextResponse.json({ error: 'email, password et full_name requis' }, { status: 400 })
    }

    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    // Vérifier qu'il n'existe pas déjà un saas_admin
    const existing = await adminDb.collection('saas_admins').limit(1).get()
    if (!existing.empty) {
      return NextResponse.json(
        { error: 'Un saas_admin existe déjà — bootstrap non autorisé' },
        { status: 409 }
      )
    }

    // Créer le compte Firebase Auth
    const userRecord = await adminAuth.createUser({
      email,
      password,
      displayName: full_name,
    })

    // Créer le document saas_admins
    await adminDb.collection('saas_admins').doc(userRecord.uid).set({
      email,
      full_name,
      created_at: new Date().toISOString(),
    })

    return NextResponse.json({
      success: true,
      uid: userRecord.uid,
      message: `Compte SaaS admin créé pour ${email}. Pensez à désactiver cet endpoint en production.`,
    })
  } catch (err: any) {
    console.error('[saas/bootstrap-saas-admin]', err)
    if (err.code === 'auth/email-already-exists') {
      return NextResponse.json({ error: 'Un compte Firebase existe déjà avec cet email' }, { status: 409 })
    }
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
