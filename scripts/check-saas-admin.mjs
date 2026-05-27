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
  if (i > 0) env[line.slice(0,i).trim()] = line.slice(i+1).trim().replace(/^"|"$/g,'')
}

if (!getApps().length) {
  initializeApp({ credential: cert({
    projectId:   env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey:  env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g,'\n'),
  })})
}
const db = getFirestore()

const snap = await db.collection('saas_admins').get()
console.log('saas_admins docs trouvés :', snap.size)
snap.forEach(d => console.log(' -', d.id, JSON.stringify(d.data())))
