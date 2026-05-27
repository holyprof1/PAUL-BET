/**
 * Corrige le nom et l'email de l'agence associée à un utilisateur donné.
 * Usage: node scripts/fix-agency-name.mjs "Nom Agence" "nouvel-slug"
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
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

const db = getFirestore()

// UID du CEO (capitalaranya@gmail.com)
const CEO_UID = 'EXd5JQwsJyZNXq2eonSRcPSOKl12'

const newName = process.argv[2] || 'Aranya Capital'
const newSlug = process.argv[3] || newName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

console.log(`🔍 Recherche de l'agence du user ${CEO_UID}…`)

const userDoc = await db.collection('users').doc(CEO_UID).get()
if (!userDoc.exists) {
  console.error('❌ User introuvable dans Firestore')
  process.exit(1)
}

const agencyId = userDoc.data().agency_id
if (!agencyId) {
  console.error('❌ Pas de agency_id sur ce user')
  process.exit(1)
}

console.log(`📋 agency_id : ${agencyId}`)

const agencyRef = db.collection('agencies').doc(agencyId)
const agencyDoc = await agencyRef.get()
if (!agencyDoc.exists) {
  console.error('❌ Document agence introuvable')
  process.exit(1)
}

const currentData = agencyDoc.data()
console.log(`📛 Nom actuel : "${currentData.name}"`)
console.log(`🔄 Renommage → "${newName}" (slug: ${newSlug})`)

await agencyRef.update({
  name: newName,
  slug: newSlug,
})

console.log('✅ Agence mise à jour !')
console.log(`   Nouveau nom : ${newName}`)
console.log(`   Nouveau slug : ${newSlug}`)
