import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/notifications/trigger
 * Appelé depuis le client (AppLayout) après authentification.
 * Vérifie le token Firebase puis exécute la logique de notifications
 * (retards tâches + rappels) directement via Admin SDK.
 */
export async function POST(request: NextRequest) {
  try {
    // Vérifier la session Firebase
    const token = request.headers.get('x-firebase-token')
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { getAdminAuth, getAdminDb } = await import('@/lib/firebase/admin')
    const auth    = getAdminAuth()
    const adminDb = getAdminDb()

    let uid: string
    try {
      const decoded = await auth.verifyIdToken(token)
      uid = decoded.uid
    } catch {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    }

    const today = new Date().toISOString().split('T')[0]
    const now   = Date.now()
    const H     = 60 * 60 * 1000
    const D     = 24 * H
    let   sent  = 0

    // ── 1. Tâches en retard — marquage initial ────────────────────────────────
    const overdueSnap = await adminDb.collection('tasks')
      .where('due_date', '<', today)
      .where('status', 'not-in', ['done', 'overdue'])
      .where('alarm_sent', '==', false)
      .get()

    for (const taskDoc of overdueSnap.docs) {
      const task = taskDoc.data()
      if (task.assigned_to !== uid && task.created_by !== uid) continue

      await taskDoc.ref.update({ status: 'overdue', alarm_sent: true })

      await adminDb.collection('notifications').add({
        user_id:    uid,
        title:      '⚠️ Tâche en retard',
        message:    `"${task.title}" était due le ${task.due_date}. Veuillez la reprogrammer.`,
        type:       'alarm',
        task_id:    taskDoc.id,
        read:       false,
        created_at: new Date().toISOString(),
      })
      sent++
    }

    // ── 2. Rappels multi-paliers ──────────────────────────────────────────────
    //
    // Avant échéance  : J-10, J-5, J-2, Jour J, H-5, H-1, À l'heure pile
    // Après échéance  : +5h, +1j, +2j, +5j  (jusqu'à ce que la tâche soit terminée)
    //
    // maxWindow :
    //   • null   → "retard" : déclenche dès que now >= triggerTs (pas de limite haute)
    //   • valeur → fenêtre après le point de déclenchement ; si on dépasse, on ne
    //              renvoie pas le rappel (évite les doublons de session en session)

    const STAGES: Array<{
      key:       string
      offsetMs:  number        // relatif à dueMs (négatif = avant, positif = après)
      needsTime: boolean       // exige due_time sur la tâche
      maxWindow: number | null // null = overdue (pas de limite haute) ; -1 = logique date seule (d_day / d_minus_1)
      emoji:     string
      notifType: 'alarm' | 'reminder'
      title:     string
      msg:       (t: string, d: string) => string
    }> = [
      // ─── Avant échéance ────────────────────────────────────────────────────
      {
        key: 'd_minus_10', offsetMs: -10 * D, needsTime: false, maxWindow: D,
        emoji: '📌', notifType: 'reminder', title: 'Rappel — dans 10 jours',
        msg: (t, d) => `"${t}" est à faire dans 10 jours (échéance : ${d}).`,
      },
      {
        key: 'd_minus_5', offsetMs: -5 * D, needsTime: false, maxWindow: D,
        emoji: '📌', notifType: 'reminder', title: 'Rappel — dans 5 jours',
        msg: (t, d) => `"${t}" est à faire dans 5 jours (échéance : ${d}).`,
      },
      {
        key: 'd_minus_2', offsetMs: -2 * D, needsTime: false, maxWindow: D,
        emoji: '⚡', notifType: 'reminder', title: 'Rappel — dans 2 jours',
        msg: (t, d) => `"${t}" est à faire dans 2 jours (échéance : ${d}).`,
      },
      // J-1 : rappel la veille — maxWindow: -1 = comparaison de date pure
      //   → se déclenche sur n'importe quelle ouverture de session la veille,
      //     quel que soit l'heure (pas de fenêtre expirante)
      {
        key: 'd_minus_1', offsetMs: -1 * D, needsTime: false, maxWindow: -1,
        emoji: '🔔', notifType: 'reminder', title: 'Rappel — demain !',
        msg: (t, d) => `"${t}" est à faire demain (${d}).`,
      },
      // Jour J : maxWindow: -1 = comparaison de date pure
      //   → se déclenche à n'importe quelle heure le jour J, même si l'app
      //     n'était pas ouverte à minuit
      {
        key: 'd_day', offsetMs: 0, needsTime: false, maxWindow: -1,
        emoji: '📅', notifType: 'alarm', title: "Rappel — aujourd'hui !",
        msg: (t, d) => `"${t}" est à faire aujourd'hui (${d}).`,
      },
      {
        key: 'h_minus_5', offsetMs: -5 * H, needsTime: true, maxWindow: 2 * H,
        emoji: '⏰', notifType: 'reminder', title: 'Rappel — dans 5 heures',
        msg: (t, d) => `"${t}" est à faire dans 5 heures (${d}).`,
      },
      {
        key: 'h_minus_1', offsetMs: -1 * H, needsTime: true, maxWindow: 2 * H,
        emoji: '🔔', notifType: 'alarm', title: 'Rappel — dans 1 heure',
        msg: (t, d) => `"${t}" est à faire dans 1 heure (${d}).`,
      },
      {
        key: 'now', offsetMs: 0, needsTime: true, maxWindow: 2 * H,
        emoji: '🚨', notifType: 'alarm', title: 'À faire maintenant !',
        msg: (t, d) => `"${t}" doit être réalisé maintenant (${d}).`,
      },
      // ─── En retard ─────────────────────────────────────────────────────────
      {
        key: 'late_5h', offsetMs: 5 * H, needsTime: true, maxWindow: null,
        emoji: '🔴', notifType: 'alarm', title: 'En retard — 5 heures',
        msg: (t, d) => `"${t}" est en retard de 5 heures (prévu le ${d}).`,
      },
      {
        key: 'late_1d', offsetMs: 1 * D, needsTime: false, maxWindow: null,
        emoji: '🔴', notifType: 'alarm', title: 'En retard — 1 jour',
        msg: (t, d) => `"${t}" est en retard d'1 jour (prévu le ${d}).`,
      },
      {
        key: 'late_2d', offsetMs: 2 * D, needsTime: false, maxWindow: null,
        emoji: '🔴', notifType: 'alarm', title: 'En retard — 2 jours',
        msg: (t, d) => `"${t}" est en retard de 2 jours (prévu le ${d}).`,
      },
      {
        key: 'late_5d', offsetMs: 5 * D, needsTime: false, maxWindow: null,
        emoji: '🔴', notifType: 'alarm', title: 'En retard — 5 jours',
        msg: (t, d) => `"${t}" est en retard de 5 jours (prévu le ${d}).`,
      },
    ]

    // Toutes les tâches non terminées (inclut overdue pour les rappels de retard)
    const tasksSnap = await adminDb.collection('tasks')
      .where('status', 'not-in', ['done'])
      .get()

    for (const taskDoc of tasksSnap.docs) {
      const task = taskDoc.data()
      if (!task.due_date) continue
      if (task.assigned_to !== uid && task.created_by !== uid) continue

      const reminders_sent: string[] = task.reminders_sent || []

      // dueMs avec heure si disponible, sinon minuit
      const dueMs    = new Date(`${task.due_date}T${task.due_time ?? '00:00'}:00`).getTime()
      const dueLabel = task.due_time
        ? `${task.due_date} à ${task.due_time}`
        : task.due_date

      const newlySent: string[] = []

      for (const stage of STAGES) {
        // Déjà envoyé pour cette tâche
        if (reminders_sent.includes(stage.key)) continue

        // Certains paliers exigent une heure précise
        if (stage.needsTime && !task.due_time) continue

        const triggerTs = dueMs + stage.offsetMs

        if (stage.maxWindow === null) {
          // Palier "en retard" : déclenche dès que le seuil est dépassé (pas de limite haute)
          if (now < triggerTs) continue
        } else if (stage.maxWindow === -1) {
          // Palier "date pure" (d_day, d_minus_1) : comparaison de date ISO, indépendante de l'heure.
          // Se déclenche dès qu'on est le bon jour calendaire, quelle que soit l'heure d'ouverture.
          // dueDate UTC du trigger = YYYY-MM-DD de (dueMs + offsetMs)
          const triggerDate = new Date(triggerTs).toISOString().split('T')[0]
          if (today !== triggerDate) continue
        } else {
          // Palier "avant/pendant" avec fenêtre temporelle : [triggerTs, triggerTs + maxWindow]
          if (now < triggerTs) continue
          if (now > triggerTs + stage.maxWindow) continue
        }

        await adminDb.collection('notifications').add({
          user_id:    uid,
          title:      `${stage.emoji} ${stage.title}`,
          message:    stage.msg(task.title, dueLabel),
          type:       stage.notifType,
          task_id:    taskDoc.id,
          read:       false,
          created_at: new Date().toISOString(),
        })
        newlySent.push(stage.key)
        sent++
      }

      if (newlySent.length > 0) {
        await taskDoc.ref.update({
          reminders_sent: [...reminders_sent, ...newlySent],
        })
      }
    }

    // ── 3. Posts de production en retard ─────────────────────────────────────
    const prodSnap = await adminDb.collection('production_posts')
      .where('deadline', '<', today)
      .where('production_status', 'not-in', ['termine', 'en_retard'])
      .where('responsible_prod', '==', uid)
      .get()

    for (const prodDoc of prodSnap.docs) {
      const post = prodDoc.data()
      await prodDoc.ref.update({ production_status: 'en_retard' })
      await adminDb.collection('notifications').add({
        user_id:    uid,
        title:      '🔴 Production en retard',
        message:    `Le post "${post.title}" a dépassé sa deadline de production (${post.deadline}).`,
        type:       'alarm',
        read:       false,
        created_at: new Date().toISOString(),
      })
      sent++
    }

    // ── 4. Rappel mensuel J-20 : créer le calendrier éditorial du mois suivant ──
    //
    // Se déclenche uniquement le 20 du mois, une seule fois par mois par
    // utilisateur (verrou dans notification_locks/{uid}_editorial_{YYYY-MM}).
    // Envoyé uniquement aux CEO et managers.
    const dayOfMonth = new Date().getDate()
    if (dayOfMonth === 20) {
      const yearMonth = today.slice(0, 7)                        // "YYYY-MM"
      const lockId    = `${uid}_editorial_${yearMonth}`
      const lockRef   = adminDb.collection('notification_locks').doc(lockId)
      const lockSnap  = await lockRef.get()

      if (!lockSnap.exists) {
        // Vérifier le rôle de l'utilisateur
        const userDoc = await adminDb.collection('users').doc(uid).get()
        const role    = userDoc.data()?.role

        if (role === 'ceo' || role === 'manager') {
          // Récupérer tous les clients actifs
          const clientsSnap = await adminDb.collection('clients').get()
          const clientNames = clientsSnap.docs
            .map(d => d.data().name as string)
            .filter(Boolean)
            .sort()

          if (clientNames.length > 0) {
            // Libellé du mois prochain en français
            const nextDate = new Date()
            nextDate.setMonth(nextDate.getMonth() + 1)
            const nextMonth = nextDate.toLocaleString('fr-FR', { month: 'long', year: 'numeric' })

            await adminDb.collection('notifications').add({
              user_id:    uid,
              title:      '📅 Rappel — Calendrier éditorial',
              message:    `Pensez à créer le calendrier éditorial de ${nextMonth} pour : ${clientNames.join(', ')}.`,
              type:       'info',
              read:       false,
              created_at: new Date().toISOString(),
            })
            // Poser le verrou pour ne pas re-envoyer ce mois-ci
            await lockRef.set({ sent_at: new Date().toISOString(), uid })
            sent++
          }
        }
      }
    }

    return NextResponse.json({ ok: true, sent })
  } catch (err: any) {
    console.error('[notifications/trigger]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
