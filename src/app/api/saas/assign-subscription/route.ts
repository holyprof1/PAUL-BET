import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/assign-subscription
 * Assigne (ou renouvelle) un abonnement à une agence.
 */
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('x-firebase-token')
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const adminAuth = getAdminAuth()
    const adminDb   = getAdminDb()

    const decoded = await adminAuth.verifyIdToken(token)
    const saasDoc = await adminDb.collection('saas_admins').doc(decoded.uid).get()
    if (!saasDoc.exists) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { agency_id, plan_id } = await request.json()
    if (!agency_id || !plan_id) return NextResponse.json({ error: 'agency_id et plan_id requis' }, { status: 400 })

    const [agencyDoc, planDoc] = await Promise.all([
      adminDb.collection('agencies').doc(agency_id).get(),
      adminDb.collection('plans').doc(plan_id).get(),
    ])

    if (!agencyDoc.exists) return NextResponse.json({ error: 'Agence introuvable' }, { status: 404 })
    if (!planDoc.exists)   return NextResponse.json({ error: 'Formule introuvable' }, { status: 404 })

    const agency = agencyDoc.data()!
    const plan   = planDoc.data()!

    const start_date = new Date().toISOString().split('T')[0]
    const endDate    = new Date()
    endDate.setMonth(endDate.getMonth() + plan.duration_months)
    const end_date   = endDate.toISOString().split('T')[0]

    // Créer l'abonnement
    const subRef = await adminDb.collection('subscriptions').add({
      agency_id,
      agency_name:  agency.name,
      plan_id,
      plan_name:    plan.name,
      start_date,
      end_date,
      status:       'active',
      price_ht:     plan.price_ht,
      price_ttc:    plan.price_ttc,
      created_at:   new Date().toISOString(),
      created_by:   decoded.uid,
    })

    // Mettre à jour l'agence
    await agencyDoc.ref.update({
      plan_id,
      subscription_id: subRef.id,
      status: 'active',
    })

    return NextResponse.json({ success: true, subscription_id: subRef.id, start_date, end_date })
  } catch (err: any) {
    console.error('[saas/assign-subscription]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
