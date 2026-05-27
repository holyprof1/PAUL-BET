import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getSecurityRules } from 'firebase-admin/security-rules'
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

// Read our local rules file
const rulesSource = readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8')

console.log('Deploying Firestore rules...')
const rulesClient = getSecurityRules()
await rulesClient.releaseFirestoreRulesetFromSource(rulesSource)
console.log('✅ Firestore rules deployed successfully!')
console.log('\nRules applied:')
console.log('  - plans: public read ✓')
console.log('  - agency_requests: public create ✓')
console.log('  - calendar_events: agency isolation ✓')
console.log('  - All agency collections: agency_id isolation ✓')
