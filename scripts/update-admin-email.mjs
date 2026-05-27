import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const envContent = readFileSync(resolve(__dirname, '../.env.local'), 'utf8')
const env = {}
for (const line of envContent.split('\n')) {
  const i = line.indexOf('=')
  if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"|"$/g, '')
}

if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId:   env.FIREBASE_ADMIN_PROJECT_ID,
      clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
      privateKey:  env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  })
}

const db   = getFirestore()
const auth = getAuth()

const NEW_EMAIL = 'contact@magnet-techci.com'

// 1. Trouver l'admin dans saas_admins
const snap = await db.collection('saas_admins').get()
if (snap.empty) {
  console.error('❌ Aucun document dans saas_admins')
  process.exit(1)
}

const adminDoc  = snap.docs[0]
const adminUid  = adminDoc.id
const adminData = adminDoc.data()
const oldEmail  = adminData.email

console.log(`UID admin : ${adminUid}`)
console.log(`Email actuel : ${oldEmail}`)
console.log(`Nouvel email : ${NEW_EMAIL}`)

// 2. Mettre à jour Firebase Auth
await auth.updateUser(adminUid, { email: NEW_EMAIL })
console.log('✅ Firebase Auth mis à jour')

// 3. Mettre à jour Firestore saas_admins
await db.collection('saas_admins').doc(adminUid).update({ email: NEW_EMAIL })
console.log('✅ Firestore saas_admins mis à jour')

console.log('\n🎉 Email changé avec succès !')
console.log(`Connectez-vous maintenant avec : ${NEW_EMAIL}`)
