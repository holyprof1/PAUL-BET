// Firestore collection helpers — centralise all collection names and converters
import {
  collection, doc, query, where, orderBy, limit,
  onSnapshot, getDocs, getDoc, addDoc, setDoc,
  updateDoc, deleteDoc, serverTimestamp, Timestamp,
  type DocumentData, type QueryConstraint,
} from 'firebase/firestore'
import { db } from './client'

export const COLLECTIONS = {
  // ── Collections agence (multi-tenant) ────────────────────────────────────
  USERS: 'users',
  CLIENTS: 'clients',
  TASKS: 'tasks',
  EVENTS: 'calendar_events',
  NOTE_SESSIONS: 'note_sessions',
  NOTES: 'notes',
  CONTENT_ITEMS: 'content_items',
  NOTIFICATIONS: 'notifications',
  EDITORIAL_POSTS: 'editorial_posts',
  PRODUCTION_POSTS: 'production_posts',
  CHATS: 'chats',
  MESSAGES: 'messages',
  SETTINGS: 'settings',
  // ── Collections SaaS Magnet Technology ───────────────────────────────────
  SAAS_ADMINS: 'saas_admins',
  AGENCIES: 'agencies',
  PLANS: 'plans',
  SUBSCRIPTIONS: 'subscriptions',
  INVOICES: 'invoices',
  NOTIFICATION_LOCKS: 'notification_locks',
  AGENCY_REQUESTS: 'agency_requests',
} as const

// Convert Firestore Timestamp → ISO string throughout
export function convertDoc<T>(id: string, data: DocumentData): T {
  const converted: Record<string, unknown> = { id, ...data }
  for (const key of Object.keys(converted)) {
    if (converted[key] instanceof Timestamp) {
      converted[key] = (converted[key] as Timestamp).toDate().toISOString()
    }
  }
  return converted as T
}

export {
  collection, doc, query, where, orderBy, limit,
  onSnapshot, getDocs, getDoc, addDoc, setDoc,
  updateDoc, deleteDoc, serverTimestamp, db,
  type QueryConstraint,
}
