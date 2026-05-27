import { NextRequest, NextResponse } from 'next/server'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'

// Init Admin SDK
function getAdminDb() {
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId:   process.env.FIREBASE_ADMIN_PROJECT_ID!,
        clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL!,
        privateKey:  process.env.FIREBASE_ADMIN_PRIVATE_KEY!.replace(/\\n/g, '\n'),
      }),
    })
  }
  return { db: getFirestore(), auth: getAuth() }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { requestId, action, reviewedBy } = body as {
      requestId: string
      action: 'approve' | 'reject'
      reviewedBy: string
    }

    if (!requestId || !action || !reviewedBy) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const { db, auth } = getAdminDb()
    const reqRef = db.collection('agency_requests').doc(requestId)
    const reqDoc = await reqRef.get()

    if (!reqDoc.exists) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 })
    }

    const requestData = reqDoc.data()!

    if (requestData.status !== 'pending') {
      return NextResponse.json({ error: 'Request already processed' }, { status: 400 })
    }

    const now = new Date().toISOString()

    if (action === 'reject') {
      await reqRef.update({
        status: 'rejected',
        reviewed_at: now,
        reviewed_by: reviewedBy,
      })
      return NextResponse.json({ success: true, action: 'rejected' })
    }

    // ── APPROVE: create agency + CEO account ─────────────────────────────────
    console.log('[handle-request] approve, requestData keys:', Object.keys(requestData))

    // 1. Get plan details (plan_id peut être absent)
    let plan: FirebaseFirestore.DocumentData | undefined
    if (requestData.plan_id) {
      try {
        const planDoc = await db.collection('plans').doc(requestData.plan_id).get()
        plan = planDoc.exists ? planDoc.data() : undefined
      } catch { /* plan introuvable, on continue sans */ }
    }

    // Slug auto-généré si absent
    const slug: string = requestData.slug
      || requestData.agency_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

    // 2. Create agency document
    const agencyRef = await db.collection('agencies').add({
      name:        requestData.agency_name,
      slug,
      email:       requestData.email,
      phone:       requestData.phone ?? null,
      address:     requestData.address ?? null,
      status:      'trial',
      plan_id:     requestData.plan_id ?? null,
      created_at:  now,
      created_by:  reviewedBy,
    })

    const agencyId = agencyRef.id

    // 3. Generate a temporary password
    const tempPassword = Math.random().toString(36).slice(-8) + 'Aa1!'

    // 4. Create Firebase Auth user for CEO
    let ceoUid: string
    try {
      const existing = await auth.getUserByEmail(requestData.ceo_email)
      ceoUid = existing.uid
    } catch {
      const newUser = await auth.createUser({
        email:         requestData.ceo_email,
        password:      tempPassword,
        displayName:   requestData.ceo_name,
        emailVerified: false,
      })
      ceoUid = newUser.uid
    }

    // 5. Create Firestore user profile for CEO
    await db.collection('users').doc(ceoUid).set({
      id:         ceoUid,
      email:      requestData.ceo_email,
      full_name:  requestData.ceo_name,
      role:       'ceo',
      job_title:  'CEO',
      agency_id:  agencyId,
      is_active:  true,
      created_at: now,
    })

    // 6. Create initial subscription if plan exists
    let subscriptionId: string | null = null
    if (plan) {
      const startDate  = now.split('T')[0]
      // Essai = 14 jours, sinon duration_months * 30 jours
      const durationMs = plan.is_trial
        ? 14 * 24 * 60 * 60 * 1000
        : (plan.duration_months || 1) * 30 * 24 * 60 * 60 * 1000
      const endDate = new Date(Date.now() + durationMs).toISOString().split('T')[0]

      const subStatus = plan.is_trial ? 'trial' : 'active'

      const subRef = await db.collection('subscriptions').add({
        agency_id:   agencyId,
        agency_name: requestData.agency_name,
        plan_id:     requestData.plan_id,
        plan_name:   plan.name,
        start_date:  startDate,
        end_date:    endDate,
        status:      subStatus,
        price_ht:    plan.price_ht,
        price_ttc:   plan.price_ttc,
        is_trial:    plan.is_trial ?? false,
        created_at:  now,
        created_by:  reviewedBy,
      })

      subscriptionId = subRef.id

      // Update agency with subscription + status
      await agencyRef.update({
        subscription_id: subscriptionId,
        status: subStatus,
      })
    }

    // 7. Generate password reset link so CEO can set their own password
    let passwordResetLink: string | null = null
    try {
      passwordResetLink = await auth.generatePasswordResetLink(requestData.ceo_email)
    } catch (e) {
      console.error('Could not generate reset link:', e)
    }

    // 8. Update the request as approved
    await reqRef.update({
      status:          'approved',
      reviewed_at:     now,
      reviewed_by:     reviewedBy,
      agency_id:       agencyId,
      subscription_id: subscriptionId,
    })

    return NextResponse.json({
      success: true,
      action: 'approved',
      agencyId,
      ceoUid,
      subscriptionId,
      passwordResetLink,
      tempPassword, // Only show once — log it in SaaS admin UI
    })
  } catch (err) {
    console.error('[handle-request]', err)
    return NextResponse.json(
      { error: 'Internal error', details: String(err) },
      { status: 500 }
    )
  }
}
