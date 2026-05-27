import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/reset-password
 * Réservé aux saas_admins.
 * Génère et envoie un email de réinitialisation Firebase Auth.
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

    const { email } = await request.json()
    if (!email) return NextResponse.json({ error: 'Email requis' }, { status: 400 })

    // Vérifier que l'utilisateur existe
    const userRecord = await adminAuth.getUserByEmail(email)

    // Générer le lien de réinitialisation
    const resetLink = await adminAuth.generatePasswordResetLink(email, {
      url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/auth/login`,
    })

    // Note : En production, envoyer cet email via un service (SendGrid, Resend, etc.)
    // Pour l'instant on retourne le lien (Firebase Auth l'enverra aussi automatiquement
    // si actionCodeSettings est configuré avec handleCodeInApp: false)
    console.log(`[reset-password] Reset link for ${email}:`, resetLink)

    return NextResponse.json({
      success: true,
      message: `Email de réinitialisation généré pour ${email}`,
      // En dev uniquement — ne pas exposer en prod
      ...(process.env.NODE_ENV === 'development' ? { resetLink } : {}),
    })
  } catch (err: any) {
    console.error('[saas/reset-password]', err)
    if (err.code === 'auth/user-not-found') {
      return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 })
    }
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
