import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/bootstrap-ceo
 * Élève l'utilisateur connecté au rôle CEO si aucun CEO n'existe encore.
 * À appeler une seule fois depuis le navigateur, puis supprimer.
 */
export async function POST(request: NextRequest) {
  try {
    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    // Vérifier le token Firebase de l'utilisateur connecté
    const authHeader = request.headers.get('Authorization') || ''
    const token = authHeader.replace('Bearer ', '').trim()
    if (!token) {
      return NextResponse.json({ error: 'Token manquant' }, { status: 401 })
    }

    const decoded = await adminAuth.verifyIdToken(token)
    const uid = decoded.uid

    // Vérifier s'il y a déjà un CEO dans la base
    const ceoSnap = await adminDb.collection('users')
      .where('role', '==', 'ceo')
      .limit(1)
      .get()

    if (!ceoSnap.empty) {
      const existingCeo = ceoSnap.docs[0].data()
      return NextResponse.json({
        error: `Un CEO existe déjà : ${existingCeo.full_name || existingCeo.email}`,
        alreadyExists: true,
      }, { status: 409 })
    }

    // Aucun CEO → créer ou mettre à jour le document de l'utilisateur connecté
    const userRef = adminDb.collection('users').doc(uid)
    const userSnap = await userRef.get()

    if (userSnap.exists) {
      // Document existe mais sans rôle CEO → on met à jour
      await userRef.update({ role: 'ceo' })
    } else {
      // Document inexistant → création complète
      await userRef.set({
        email:      decoded.email || '',
        full_name:  decoded.name  || decoded.email?.split('@')[0] || 'CEO',
        role:       'ceo',
        job_title:  null,
        department: null,
        avatar_url: decoded.picture || null,
        is_active:  true,
        created_at: new Date().toISOString(),
      })
    }

    const finalSnap = await userRef.get()
    return NextResponse.json({ success: true, user: { id: uid, ...finalSnap.data() } })

  } catch (err: any) {
    console.error('bootstrap-ceo error:', err)
    return NextResponse.json({ error: err.message || 'Erreur interne' }, { status: 500 })
  }
}
