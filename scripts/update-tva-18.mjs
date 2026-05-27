/**
 * Met à jour le taux TVA de 20% → 18% sur toutes les formules payantes.
 * Recalcule le prix HT pour que le TTC reste identique.
 * HT = TTC / 1.18  (arrondi à l'unité)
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
  initializeApp({ credential: cert({
    projectId:   env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey:  env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n'),
  })})
}

const db = getFirestore()
const snap = await db.collection('plans').get()

for (const d of snap.docs) {
  const p = d.data()

  // L'essai gratuit reste à 0% TVA
  if (p.is_trial) {
    console.log(`⏭  ${p.name} — essai gratuit, pas de TVA à modifier`)
    continue
  }

  const price_ttc = p.price_ttc ?? 0
  // Nouveau HT = TTC / 1.18, arrondi à l'unité
  const price_ht  = Math.round(price_ttc / 1.18)
  const tva_amount = price_ttc - price_ht

  console.log(`📋 ${p.name}`)
  console.log(`   Avant : HT ${p.price_ht?.toLocaleString('fr-FR')} FCFA | TVA ${p.tva_rate}% | TTC ${price_ttc?.toLocaleString('fr-FR')} FCFA`)
  console.log(`   Après : HT ${price_ht.toLocaleString('fr-FR')} FCFA | TVA 18% (${tva_amount.toLocaleString('fr-FR')} FCFA) | TTC ${price_ttc.toLocaleString('fr-FR')} FCFA`)

  await d.ref.update({
    tva_rate:  18,
    price_ht,
    updated_at: new Date().toISOString(),
  })
  console.log(`   ✅ Mis à jour\n`)
}

console.log('✅ Toutes les formules sont à 18% TVA')
