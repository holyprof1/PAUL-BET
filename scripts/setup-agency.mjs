/**
 * Script de setup one-shot — à lancer UNE SEULE FOIS
 * Crée l'agence principale + migre les données existantes
 * Usage : node scripts/setup-agency.mjs
 */

import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// ── Charger .env.local manuellement ──────────────────────────────────────
const envPath = resolve(__dirname, '../.env.local')
const envContent = readFileSync(envPath, 'utf8')
const env = {}
for (const line of envContent.split('\n')) {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#')) continue
  const eqIdx = trimmed.indexOf('=')
  if (eqIdx < 0) continue
  const key = trimmed.slice(0, eqIdx).trim()
  let val = trimmed.slice(eqIdx + 1).trim()
  if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1)
  env[key] = val
}

// ── Init Firebase Admin ───────────────────────────────────────────────────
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

// ── Collections à migrer ─────────────────────────────────────────────────
const COLLECTIONS_TO_MIGRATE = [
  'users', 'clients', 'tasks', 'events', 'editorial_posts',
  'production_posts', 'note_sessions', 'chats', 'notifications',
]

async function main() {
  console.log('\n🚀 Setup Magnet Technology SaaS\n')

  // ── 1. Vérifier / créer l'agence ─────────────────────────────────────
  const agenciesSnap = await db.collection('agencies').limit(1).get()
  let agencyId

  if (!agenciesSnap.empty) {
    agencyId = agenciesSnap.docs[0].id
    const data = agenciesSnap.docs[0].data()
    console.log(`✅ Agence existante trouvée : "${data.name}" (${agencyId})`)
  } else {
    // Créer l'agence par défaut
    const agencyRef = db.collection('agencies').doc()
    agencyId = agencyRef.id
    await agencyRef.set({
      name:            'Agence principale',
      slug:            'agence-principale',
      email:           'contact@agence.fr',
      phone:           null,
      address:         null,
      logo_url:        null,
      status:          'active',
      plan_id:         null,
      subscription_id: null,
      created_at:      new Date().toISOString(),
      created_by:      'setup-script',
    })
    console.log(`✅ Agence créée : "Agence principale" (${agencyId})`)
  }

  // ── 2. Migration des données ──────────────────────────────────────────
  console.log('\n📦 Migration des données existantes...\n')
  let totalUpdated = 0
  let totalSkipped = 0

  for (const collName of COLLECTIONS_TO_MIGRATE) {
    const snap = await db.collection(collName).get()
    let updated = 0
    let skipped = 0

    // Traiter par batches de 499
    let batch = db.batch()
    let batchCount = 0

    for (const docSnap of snap.docs) {
      const data = docSnap.data()
      if (data.agency_id) { skipped++; continue }
      batch.update(docSnap.ref, { agency_id: agencyId })
      updated++
      batchCount++
      if (batchCount === 499) {
        await batch.commit()
        batch = db.batch()
        batchCount = 0
      }
    }
    if (batchCount > 0) await batch.commit()

    const icon = updated > 0 ? '  ✔' : '  —'
    console.log(`${icon}  ${collName.padEnd(20)} ${updated} mis à jour, ${skipped} déjà migrés`)
    totalUpdated += updated
    totalSkipped += skipped
  }

  // ── 3. Initialiser les 3 formules si vides ───────────────────────────
  const plansSnap = await db.collection('plans').limit(1).get()
  if (plansSnap.empty) {
    console.log('\n📋 Création des 3 formules par défaut...')
    const plans = [
      { name: '3 mois',  duration_months: 3,  price_ht: 300,  tva_rate: 20, price_ttc: 360,  features: ['Accès complet', 'Support email'],               is_active: true },
      { name: '6 mois',  duration_months: 6,  price_ht: 550,  tva_rate: 20, price_ttc: 660,  features: ['Accès complet', 'Support prioritaire', '-8%'],   is_active: true },
      { name: '12 mois', duration_months: 12, price_ht: 960,  tva_rate: 20, price_ttc: 1152, features: ['Accès complet', 'Support dédié', '-20%'],         is_active: true },
    ]
    for (const plan of plans) {
      await db.collection('plans').add({ ...plan, updated_at: new Date().toISOString() })
      console.log(`  ✔  Formule "${plan.name}" créée`)
    }
  } else {
    console.log('\n✅ Formules déjà configurées')
  }

  // ── Résumé ────────────────────────────────────────────────────────────
  console.log(`\n✅ Migration terminée`)
  console.log(`   Documents mis à jour : ${totalUpdated}`)
  console.log(`   Déjà migrés (skipped): ${totalSkipped}`)
  console.log(`\n📌 agency_id à retenir : ${agencyId}`)
  console.log('\n🔑 Identifiants de connexion SaaS Admin :')
  console.log('   Email    : admin@magnettechnology.fr')
  console.log('   Password : MagnetAdmin2026!')
  console.log('\n🌐 Connecte-toi sur : http://localhost:3000/auth/login\n')
}

main().catch(err => { console.error('❌ Erreur :', err.message); process.exit(1) })
