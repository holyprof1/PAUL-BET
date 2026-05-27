import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/impersonate
 * Réservé aux saas_admins.
 * Génère un custom token Firebase pour le CEO d'une agence,
 * permettant à l'admin de visiter le dashboard sans se déconnecter.
 */
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-firebase-token')
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    // Vérifier que l'appelant est bien un saas_admin
    const decoded = await adminAuth.verifyIdToken(token)
    const saasDoc = await adminDb.collection('saas_admins').doc(decoded.uid).get()
    if (!saasDoc.exists) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { agency_id } = await request.json()
    if (!agency_id) return NextResponse.json({ error: 'agency_id requis' }, { status: 400 })

    // Trouver le CEO de cette agence (ou le premier utilisateur actif)
    const usersSnap = await adminDb.collection('users')
      .where('agency_id', '==', agency_id)
      .get()

    if (usersSnap.empty) {
      return NextResponse.json({ error: 'Aucun utilisateur dans cette agence' }, { status: 404 })
    }

    // Priorité : CEO > Manager > tout autre
    const users = usersSnap.docs.map(d => ({ uid: d.id, ...d.data() as any }))
    const ceo = users.find(u => u.role === 'ceo') ?? users.find(u => u.role === 'manager') ?? users[0]

    // Générer un custom token (valable 1h) pour ce user
    const customToken = await adminAuth.createCustomToken(ceo.uid, {
      impersonated_by: decoded.uid, // traçabilité
      agency_id,
    })

    return NextResponse.json({
      success: true,
      customToken,
      user: {
        uid:       ceo.uid,
        email:     ceo.email,
        full_name: ceo.full_name,
        role:      ceo.role,
      },
    })
  } catch (err: any) {
    console.error('[saas/impersonate]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
