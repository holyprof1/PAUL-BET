import type { App } from 'firebase-admin/app'

let _adminApp: App | null = null
let _adminAuth: ReturnType<typeof import('firebase-admin/auth').getAuth> | null = null
let _adminDb: ReturnType<typeof import('firebase-admin/firestore').getFirestore> | null = null

export function getAdminApp(): App {
  if (_adminApp) return _adminApp

  const { initializeApp, getApps, cert } = require('firebase-admin/app')
  if (getApps().length > 0) {
    _adminApp = getApps()[0]
    return _adminApp!
  }

  _adminApp = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  })
  return _adminApp!
}

export function getAdminAuth() {
  if (_adminAuth) return _adminAuth
  const { getAuth } = require('firebase-admin/auth')
  _adminAuth = getAuth(getAdminApp())
  return _adminAuth!
}

export function getAdminDb() {
  if (_adminDb) return _adminDb
  const { getFirestore } = require('firebase-admin/firestore')
  _adminDb = getFirestore(getAdminApp())
  return _adminDb!
}
