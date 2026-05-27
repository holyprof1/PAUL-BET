import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Load env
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

const TRIAL_PLAN = {
  name: 'Essai gratuit',
  duration_months: 0,
  price_ht: 0,
  tva_rate: 0,
  price_ttc: 0,
  features: [
    'Calendrier éditorial illimité',
    'Calendrier de production',
    'Gestion des tâches',
    'Notifications & rappels',
    'Rapports PDF',
    'Chat équipe',
    'Enregistrement réunion IA',
  ],
  is_active: true,
  is_trial: true,
  updated_at: new Date().toISOString(),
}

const ref = db.collection('plans').doc('plan_trial')
const existing = await ref.get()

if (existing.exists) {
  console.log('⏭️  plan_trial existe déjà — mise à jour des champs is_trial et is_active')
  await ref.update({ is_trial: true, is_active: true, updated_at: new Date().toISOString() })
} else {
  await ref.set(TRIAL_PLAN)
  console.log('✅ plan_trial créé avec succès')
}

console.log('\n📋 Contenu du plan :')
console.log(JSON.stringify(TRIAL_PLAN, null, 2))
console.log('\n✅ Terminé.')
