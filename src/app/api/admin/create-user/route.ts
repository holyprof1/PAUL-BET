import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    const { email, full_name, role, password, job_title, department, agency_id } = await request.json()

    if (!email || !full_name || !password) {
      return NextResponse.json({ error: 'Champs requis manquants' }, { status: 400 })
    }

    const userRecord = await adminAuth.createUser({ email, password, displayName: full_name })

    await adminDb.collection('users').doc(userRecord.uid).set({
      email,
      full_name,
      role:        role        || 'employee',
      job_title:   job_title   || null,
      department:  department  || null,
      avatar_url:  null,
      is_active:   true,
      agency_id:   agency_id   || null,
      created_at:  new Date().toISOString(),
    })

    return NextResponse.json({ uid: userRecord.uid, success: true })
  } catch (error: any) {
    const message =
      error.code === 'auth/email-already-exists'
        ? 'Cet email est déjà utilisé'
        : error.message || 'Erreur interne'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
