import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/saas/migrate-existing-data
 * Script de migration one-shot : ajoute agency_id sur tous les documents
 * des collections existantes qui n'en ont pas encore.
 * Protected by bootstrap secret.
 */

const COLLECTIONS_TO_MIGRATE = [
  'users',
  'clients',
  'tasks',
  'events',
  'notes',
  'messages',
  'productions',
  'reports',
]

export async function POST(request: NextRequest) {
  try {
    const secret = request.headers.get('x-bootstrap-secret')
    const expectedSecret = process.env.BOOTSTRAP_SECRET

    if (!expectedSecret || secret !== expectedSecret) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
    }

    const { agency_id } = await request.json()
    if (!agency_id) {
      return NextResponse.json({ error: 'agency_id requis' }, { status: 400 })
    }

    const { getAdminDb } = await import('@/lib/firebase/admin')
    const adminDb = getAdminDb()

    const results: Record<string, { updated: number; skipped: number }> = {}

    for (const collectionName of COLLECTIONS_TO_MIGRATE) {
      const snap = await adminDb.collection(collectionName).get()
      let updated = 0
      let skipped = 0

      const batch = adminDb.batch()
      let batchCount = 0

      for (const docSnap of snap.docs) {
        const data = docSnap.data()
        if (data.agency_id) {
          skipped++
          continue
        }
        batch.update(docSnap.ref, { agency_id })
        updated++
        batchCount++

        // Firestore batch limit = 500
        if (batchCount === 499) {
          await batch.commit()
          batchCount = 0
        }
      }

      if (batchCount > 0) {
        await batch.commit()
      }

      results[collectionName] = { updated, skipped }
    }

    const totalUpdated = Object.values(results).reduce((s, r) => s + r.updated, 0)
    const totalSkipped = Object.values(results).reduce((s, r) => s + r.skipped, 0)

    return NextResponse.json({
      success: true,
      agency_id,
      totalUpdated,
      totalSkipped,
      details: results,
    })
  } catch (err: any) {
    console.error('[saas/migrate-existing-data]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
