import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { createSign } from 'crypto'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Load env
const envContent = readFileSync(resolve(__dirname, '../.env.local'), 'utf8')
const env = {}
for (const line of envContent.split('\n')) {
  const i = line.indexOf('=')
  if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"|"$/g, '')
}

const PROJECT_ID   = env.FIREBASE_ADMIN_PROJECT_ID
const CLIENT_EMAIL = env.FIREBASE_ADMIN_CLIENT_EMAIL
const PRIVATE_KEY  = env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')

// ── Generate OAuth2 JWT token ──────────────────────────────────────────────
function base64url(str) {
  return Buffer.from(str).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

async function getAccessToken() {
  const now    = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim  = base64url(JSON.stringify({
    iss:   CLIENT_EMAIL,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform',
    aud:   'https://oauth2.googleapis.com/token',
    iat:   now,
    exp:   now + 3600,
  }))

  const sign = createSign('RSA-SHA256')
  sign.update(`${header}.${claim}`)
  const signature = sign.sign(PRIVATE_KEY, 'base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')

  const jwt = `${header}.${claim}.${signature}`

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
  })
  const data = await res.json()
  if (!data.access_token) throw new Error(`Auth failed: ${JSON.stringify(data)}`)
  return data.access_token
}

// ── Index definitions ──────────────────────────────────────────────────────
const INDEXES = [
  {
    collection: 'note_sessions',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'date',      order: 'DESCENDING' },
    ],
  },
  {
    collection: 'editorial_posts',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'month',     order: 'ASCENDING' },
    ],
  },
  {
    collection: 'editorial_posts',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'post_date', order: 'ASCENDING' },
    ],
  },
  {
    collection: 'editorial_posts',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'client_id', order: 'ASCENDING' },
      { fieldPath: 'month',     order: 'ASCENDING' },
    ],
  },
  {
    collection: 'production_posts',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'post_date', order: 'ASCENDING' },
    ],
  },
  {
    collection: 'production_posts',
    fields: [
      { fieldPath: 'agency_id',        order: 'ASCENDING' },
      { fieldPath: 'editorial_post_id',order: 'ASCENDING' },
    ],
  },
  {
    collection: 'production_posts',
    fields: [
      { fieldPath: 'deadline',          order: 'ASCENDING' },
      { fieldPath: 'production_status', order: 'ASCENDING' },
      { fieldPath: 'responsible_prod',  order: 'ASCENDING' },
    ],
  },
  {
    collection: 'tasks',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'due_date',  order: 'ASCENDING' },
    ],
  },
  {
    collection: 'tasks',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'status',    order: 'ASCENDING' },
    ],
  },
  {
    collection: 'calendar_events',
    fields: [
      { fieldPath: 'agency_id', order: 'ASCENDING' },
      { fieldPath: 'start',     order: 'ASCENDING' },
    ],
  },
  {
    collection: 'notifications',
    fields: [
      { fieldPath: 'user_id',    order: 'ASCENDING' },
      { fieldPath: 'created_at', order: 'DESCENDING' },
    ],
  },
  {
    collection: 'subscriptions',
    fields: [
      { fieldPath: 'status',   order: 'ASCENDING' },
      { fieldPath: 'end_date', order: 'ASCENDING' },
    ],
  },
  {
    collection: 'invoices',
    fields: [
      { fieldPath: 'agency_id',  order: 'ASCENDING' },
      { fieldPath: 'created_at', order: 'DESCENDING' },
    ],
  },
]

// ── Create indexes via REST API ────────────────────────────────────────────
console.log(`Project: ${PROJECT_ID}`)
const token = await getAccessToken()
console.log('✅ Authenticated\n')

let created = 0, skipped = 0, failed = 0

for (const idx of INDEXES) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/collectionGroups/${idx.collection}/indexes`

  const body = {
    queryScope: 'COLLECTION',
    fields: idx.fields.map(f => ({ fieldPath: f.fieldPath, order: f.order })),
  }

  const res = await fetch(url, {
    method:  'POST',
    headers: {
      Authorization:  `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  const data = await res.json()

  const label = `${idx.collection} [${idx.fields.map(f => f.fieldPath).join(' + ')}]`

  if (res.status === 200 || res.status === 201) {
    console.log(`✅ Creating: ${label}`)
    created++
  } else if (res.status === 409 || data?.error?.status === 'ALREADY_EXISTS') {
    console.log(`⏭️  Already exists: ${label}`)
    skipped++
  } else {
    console.error(`❌ Failed (${res.status}): ${label}`)
    console.error(`   ${data?.error?.message || JSON.stringify(data)}`)
    failed++
  }
}

console.log(`\n📊 Done — Created: ${created} | Already existed: ${skipped} | Failed: ${failed}`)
console.log('⏳ Indexes build in the background (usually 1–5 minutes).')
