/**
 * notifyAgency — envoie une notification à tous les membres d'une agence.
 * Utilise un writeBatch pour l'atomicité.
 */
import { collection, query, where, getDocs, writeBatch, doc } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'

export interface ActivityPayload {
  type: 'activity' | 'alarm' | 'reminder' | 'info' | 'warning'
  title: string
  message: string
  link?: string
  task_id?: string
  chat_id?: string
  actor_name: string
  actor_uid: string
}

export async function notifyAgency(
  agencyId: string | null | undefined,
  payload: ActivityPayload,
): Promise<void> {
  if (!agencyId) {
    console.warn('[notifyAgency] agencyId est null/undefined — notifications ignorées')
    return
  }

  try {
    const usersSnap = await getDocs(
      query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)),
    )

    console.log(`[notifyAgency] ${usersSnap.size} user(s) trouvé(s) pour agency ${agencyId}`)

    const batch = writeBatch(db)
    const now   = new Date().toISOString()
    let count   = 0

    usersSnap.docs.forEach(userDoc => {
      const ref = doc(collection(db, COLLECTIONS.NOTIFICATIONS))
      batch.set(ref, {
        user_id:    userDoc.id,
        agency_id:  agencyId,
        type:       payload.type,
        title:      payload.title,
        message:    payload.message,
        link:       payload.link   ?? null,
        task_id:    payload.task_id ?? null,
        chat_id:    payload.chat_id ?? null,
        actor_name: payload.actor_name,
        actor_uid:  payload.actor_uid,
        read:       false,
        created_at: now,
      })
      count++
    })

    if (count === 0) {
      console.warn('[notifyAgency] Aucun membre trouvé dans cette agence — batch annulé')
      return
    }

    await batch.commit()
    console.log(`[notifyAgency] ✅ ${count} notification(s) créée(s) — "${payload.title}"`)
  } catch (err) {
    console.error('[notifyAgency] ERREUR:', err)
  }
}
