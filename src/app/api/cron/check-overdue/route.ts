import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { getAdminDb } = await import('@/lib/firebase/admin')
  const adminDb = getAdminDb()

  const today       = new Date().toISOString().split('T')[0]
  const tomorrowDate = new Date(); tomorrowDate.setDate(tomorrowDate.getDate() + 1)
  const tomorrow    = tomorrowDate.toISOString().split('T')[0]

  // ── 1. Tâches en retard ───────────────────────────────────────────────────
  const tasksSnap = await adminDb.collection('tasks')
    .where('due_date', '<', today)
    .where('status', 'not-in', ['done', 'overdue'])
    .where('alarm_sent', '==', false)
    .get()

  let notifiedTasks = 0
  for (const taskDoc of tasksSnap.docs) {
    const task = taskDoc.data()
    await taskDoc.ref.update({ status: 'overdue', alarm_sent: true })

    const notifs = []
    if (task.assigned_to) notifs.push({
      user_id: task.assigned_to,
      title: '⚠️ Tâche en retard',
      message: `"${task.title}" était due le ${task.due_date}. Veuillez la reprogrammer.`,
      type: 'alarm', task_id: taskDoc.id, read: false, created_at: new Date().toISOString(),
    })
    if (task.created_by && task.created_by !== task.assigned_to) notifs.push({
      user_id: task.created_by,
      title: '⚠️ Tâche en retard',
      message: `"${task.title}" est en retard depuis le ${task.due_date}.`,
      type: 'alarm', task_id: taskDoc.id, read: false, created_at: new Date().toISOString(),
    })
    for (const n of notifs) await adminDb.collection('notifications').add(n)
    notifiedTasks++
  }

  // ── 2. Posts de production en retard ─────────────────────────────────────
  const prodSnap = await adminDb.collection('production_posts')
    .where('deadline', '<', today)
    .where('production_status', 'not-in', ['termine', 'en_retard'])
    .get()

  let notifiedProd = 0
  for (const prodDoc of prodSnap.docs) {
    const post = prodDoc.data()
    await prodDoc.ref.update({ production_status: 'en_retard' })

    // Notifie le responsable prod
    if (post.responsible_prod) {
      await adminDb.collection('notifications').add({
        user_id: post.responsible_prod,
        title: '🔴 Production en retard',
        message: `Le post "${post.title}" a dépassé sa deadline de production (${post.deadline}).`,
        type: 'alarm', read: false, created_at: new Date().toISOString(),
      })
    }
    notifiedProd++
  }

  // ── 3. Posts de production avec deadline demain → rappel ─────────────────
  const prodTomorrowSnap = await adminDb.collection('production_posts')
    .where('deadline', '==', tomorrow)
    .where('production_status', '==', 'en_cours')
    .get()

  for (const d of prodTomorrowSnap.docs) {
    const post = d.data()
    if (!post.responsible_prod) continue
    await adminDb.collection('notifications').add({
      user_id: post.responsible_prod,
      title: '⏰ Deadline demain',
      message: `Le post "${post.title}" doit être prêt demain (${tomorrow}).`,
      type: 'reminder', read: false, created_at: new Date().toISOString(),
    })
  }

  // ── 4. Rappel livraisons content_items demain ─────────────────────────────
  const contentSnap = await adminDb.collection('content_items')
    .where('delivery_date', '==', tomorrow)
    .where('status', '!=', 'done')
    .get()

  for (const d of contentSnap.docs) {
    const item = d.data()
    if (!item.assigned_to) continue
    let clientName = 'le client'
    if (item.client_id) {
      const c = await adminDb.collection('clients').doc(item.client_id).get()
      if (c.exists) clientName = c.data()?.name || clientName
    }
    await adminDb.collection('notifications').add({
      user_id: item.assigned_to,
      title: '📦 Livraison demain',
      message: `"${item.title}" pour ${clientName} doit être livré demain.`,
      type: 'reminder', read: false, created_at: new Date().toISOString(),
    })
  }

  return NextResponse.json({
    success: true,
    overdue_tasks: notifiedTasks,
    overdue_production: notifiedProd,
    production_reminders: prodTomorrowSnap.size,
    content_reminders: contentSnap.size,
  })
}
