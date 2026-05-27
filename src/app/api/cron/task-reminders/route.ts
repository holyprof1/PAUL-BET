import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// ── Définition des paliers de rappel ─────────────────────────────────────────
// key        : identifiant unique stocké dans reminders_sent[]
// offsetMs   : décalage en ms par rapport à la date/heure d'échéance (négatif = avant)
// needsTime  : true = uniquement si due_time est défini sur la tâche
// emoji/title/message : contenu de la notification

interface ReminderStage {
  key: string
  offsetMs: number
  needsTime: boolean
  emoji: string
  title: string
  message: (taskTitle: string, dueLabel: string) => string
}

const H  = 60 * 60 * 1000
const D  = 24 * H

const STAGES: ReminderStage[] = [
  {
    key: 'd_minus_10', offsetMs: -10 * D, needsTime: false,
    emoji: '🗓️', title: 'Rappel — dans 10 jours',
    message: (t, d) => `"${t}" est à faire dans 10 jours (échéance : ${d}).`,
  },
  {
    key: 'd_minus_5', offsetMs: -5 * D, needsTime: false,
    emoji: '⏰', title: 'Rappel — dans 5 jours',
    message: (t, d) => `"${t}" est à faire dans 5 jours (échéance : ${d}).`,
  },
  {
    key: 'd_minus_2', offsetMs: -2 * D, needsTime: false,
    emoji: '⚡', title: 'Rappel — dans 2 jours',
    message: (t, d) => `"${t}" est à faire dans 2 jours (échéance : ${d}).`,
  },
  {
    key: 'd_day', offsetMs: 0, needsTime: false,
    emoji: '📅', title: "Rappel — aujourd'hui !",
    message: (t, d) => `"${t}" est à faire aujourd'hui (${d}).`,
  },
  {
    key: 'h_minus_5', offsetMs: -5 * H, needsTime: true,
    emoji: '⏱️', title: 'Rappel — dans 5 heures',
    message: (t, d) => `"${t}" est à faire dans 5 heures (${d}).`,
  },
  {
    key: 'h_minus_1', offsetMs: -1 * H, needsTime: true,
    emoji: '🔔', title: 'Rappel — dans 1 heure',
    message: (t, d) => `"${t}" est à faire dans 1 heure (${d}).`,
  },
  {
    key: 'h_now', offsetMs: 0, needsTime: true,
    emoji: '🚨', title: 'À faire maintenant',
    message: (t, d) => `"${t}" doit être fait maintenant (${d}).`,
  },
  {
    key: 'h_plus_5', offsetMs: +5 * H, needsTime: true,
    emoji: '⚠️', title: 'En retard de 5 heures',
    message: (t, d) => `"${t}" est en retard de 5 heures (échéance : ${d}).`,
  },
  {
    key: 'd_plus_1', offsetMs: +1 * D, needsTime: false,
    emoji: '🔴', title: 'En retard — 1 jour',
    message: (t, d) => `"${t}" est en retard d'1 jour (échéance : ${d}).`,
  },
  {
    key: 'd_plus_2', offsetMs: +2 * D, needsTime: false,
    emoji: '🔴', title: 'En retard — 2 jours',
    message: (t, d) => `"${t}" est en retard de 2 jours (échéance : ${d}).`,
  },
  {
    key: 'd_plus_5', offsetMs: +5 * D, needsTime: false,
    emoji: '🔴', title: 'En retard — 5 jours',
    message: (t, d) => `"${t}" est en retard de 5 jours (échéance : ${d}).`,
  },
]

// Formate une date YYYY-MM-DD en "dd/MM/yyyy"
function fmtDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

// Construit le timestamp d'échéance (ms) depuis due_date + due_time éventuel
// Pour les paliers sans heure (needsTime=false), on utilise minuit du jour d'échéance
function dueTs(dueDate: string, dueTime?: string): number {
  const base = new Date(`${dueDate}T${dueTime ?? '00:00'}:00`)
  return base.getTime()
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { getAdminDb } = await import('@/lib/firebase/admin')
  const adminDb = getAdminDb()

  const now = Date.now()

  // Récupérer toutes les tâches non terminées ayant une échéance
  const snap = await adminDb.collection('tasks')
    .where('status', 'not-in', ['done'])
    .get()

  let totalSent = 0

  for (const taskDoc of snap.docs) {
    const task = taskDoc.data()
    if (!task.due_date) continue

    const reminders_sent: string[] = task.reminders_sent || []
    const dueMs    = dueTs(task.due_date, task.due_time)
    const dueLabel = task.due_time
      ? `${fmtDate(task.due_date)} à ${task.due_time}`
      : fmtDate(task.due_date)

    // Destinataires : assigné + créateur (si différents)
    const recipients = new Set<string>()
    if (task.assigned_to) recipients.add(task.assigned_to)
    if (task.created_by)  recipients.add(task.created_by)

    const newlySent: string[] = []

    for (const stage of STAGES) {
      // Déjà envoyé ?
      if (reminders_sent.includes(stage.key)) continue

      // Palier heure uniquement si due_time renseigné
      if (stage.needsTime && !task.due_time) continue

      // Le seuil est atteint quand now >= dueMs + offsetMs
      const triggerTs = dueMs + stage.offsetMs

      // Pour les paliers AVANT échéance (offset négatif) :
      // on n'envoie que si on est dans une fenêtre de ±1h autour du trigger
      // (évite d'envoyer tous les rappels passés d'un coup si la tâche est ancienne)
      const WINDOW = H // 1 heure de tolérance
      if (now < triggerTs - WINDOW) continue   // trop tôt
      if (now > triggerTs + WINDOW && stage.offsetMs < 0) continue  // fenêtre expirée pour les rappels futurs

      // Pour les paliers APRÈS échéance (offset positif ou 0), pas de fenêtre expirée —
      // on envoie dès que le seuil est atteint, tant que la tâche n'est pas terminée
      if (stage.offsetMs >= 0 && now < triggerTs) continue

      // Envoyer la notification à chaque destinataire
      const notif = {
        title:      `${stage.emoji} ${stage.title}`,
        message:    stage.message(task.title, dueLabel),
        type:       stage.offsetMs >= 0 ? 'alarm' : 'reminder',
        read:       false,
        task_id:    taskDoc.id,
        created_at: new Date().toISOString(),
      }

      for (const uid of recipients) {
        await adminDb.collection('notifications').add({ ...notif, user_id: uid })
      }

      newlySent.push(stage.key)
      totalSent++
    }

    // Mettre à jour reminders_sent si de nouveaux rappels ont été envoyés
    if (newlySent.length > 0) {
      await taskDoc.ref.update({
        reminders_sent: [...reminders_sent, ...newlySent],
      })
    }
  }

  return NextResponse.json({ success: true, notifications_sent: totalSent })
}
