import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/create-agency
 * Réservé aux saas_admins.
 * Crée l'agence + le compte CEO via Firebase Admin SDK.
 */
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-firebase-token')
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    // Vérifier que l'appelant est saas_admin
    const decoded = await adminAuth.verifyIdToken(token)
    const saasDoc = await adminDb.collection('saas_admins').doc(decoded.uid).get()
    if (!saasDoc.exists) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = await request.json()
    const { name, slug, email, phone, address, ceo_name, ceo_email, ceo_password } = body

    if (!name || !slug || !email || !ceo_email || !ceo_password) {
      return NextResponse.json({ error: 'Champs manquants' }, { status: 400 })
    }

    // Vérifier l'unicité du slug
    const slugSnap = await adminDb.collection('agencies').where('slug', '==', slug).limit(1).get()
    if (!slugSnap.empty) {
      return NextResponse.json({ error: `Le slug "${slug}" est déjà utilisé` }, { status: 400 })
    }

    // 1. Créer le document agence
    const agencyRef = adminDb.collection('agencies').doc()
    const agencyId  = agencyRef.id

    await agencyRef.set({
      name,
      slug,
      email,
      phone:   phone   || null,
      address: address || null,
      logo_url: null,
      status: 'trial',
      plan_id: null,
      subscription_id: null,
      created_at: new Date().toISOString(),
      created_by: decoded.uid,
    })

    // 2. Créer le compte Firebase Auth pour le CEO
    const ceoAuth = await adminAuth.createUser({
      email:       ceo_email,
      password:    ceo_password,
      displayName: ceo_name || name,
    })

    // 3. Créer le document Firestore user pour le CEO
    await adminDb.collection('users').doc(ceoAuth.uid).set({
      email:      ceo_email,
      full_name:  ceo_name || name,
      role:       'ceo',
      job_title:  'directeur_general',
      department: 'Direction',
      avatar_url: null,
      is_active:  true,
      agency_id:  agencyId,
      created_at: new Date().toISOString(),
    })

    return NextResponse.json({ success: true, agencyId, ceoUid: ceoAuth.uid })
  } catch (err: any) {
    console.error('[saas/create-agency]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
