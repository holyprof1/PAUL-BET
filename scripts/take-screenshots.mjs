import { chromium } from 'playwright'
import { mkdirSync, readFileSync, existsSync, unlinkSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(__dirname, '../public/screenshots')
mkdirSync(outDir, { recursive: true })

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

const BASE    = 'http://localhost:3000'
const API_KEY = env.NEXT_PUBLIC_FIREBASE_API_KEY
const UID     = 'EXd5JQwsJyZNXq2eonSRcPSOKl12' // CEO with agency_id

// ── 1. Get user info + tokens ──────────────────────────────────────────────
console.log('🔑 Generating custom token…')
const adminAuth = getAuth()
const [customToken, userRecord] = await Promise.all([
  adminAuth.createCustomToken(UID),
  adminAuth.getUser(UID),
])
console.log('✅ User:', userRecord.email)

// Exchange custom token for ID token + refresh token
const tokenRes = await fetch(
  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${API_KEY}`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  }
)
const tokenData = await tokenRes.json()
if (!tokenData.idToken) { console.error('Token exchange failed:', tokenData); process.exit(1) }
console.log('✅ Got ID token + refresh token')

const { idToken, refreshToken } = tokenData
const expirationTime = Date.now() + 3600 * 1000

// Build Firebase auth localStorage entry (matches what Firebase SDK writes)
const authUserKey = `firebase:authUser:${API_KEY}:[DEFAULT]`
const authUserValue = JSON.stringify({
  uid: UID,
  email: userRecord.email || '',
  emailVerified: userRecord.emailVerified || false,
  displayName: userRecord.displayName || '',
  isAnonymous: false,
  providerData: userRecord.providerData || [],
  stsTokenManager: {
    refreshToken,
    accessToken: idToken,
    expirationTime,
  },
  createdAt: String(userRecord.tokensValidAfterTime ? new Date(userRecord.tokensValidAfterTime).getTime() : Date.now()),
  lastLoginAt: String(Date.now()),
  apiKey: API_KEY,
  appName: '[DEFAULT]',
})

// ── 2. Launch browser & inject auth state ─────────────────────────────────
console.log('🚀 Launching browser…')
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
})

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
})

// Set session cookie (for middleware)
await context.addCookies([{
  name: 'firebase-session',
  value: idToken,
  domain: 'localhost',
  path: '/',
}])

const page = await context.newPage()

// Navigate to app first so localStorage is in the right origin
await page.goto(`${BASE}/auth/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })

// Inject Firebase auth state into localStorage
await page.evaluate(({ key, value }) => {
  localStorage.setItem(key, value)
}, { key: authUserKey, value: authUserValue })

console.log('✅ Auth state injected into localStorage')

// ── 3. Take screenshots ────────────────────────────────────────────────────
async function shot(name, url, waitFor) {
  console.log(`📸 ${name}…`)
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  // Wait for loading spinner to disappear
  try {
    await page.waitForSelector('.animate-spin', { state: 'hidden', timeout: 12000 })
  } catch { /* spinner might not exist, just continue */ }
  // Wait for a specific content selector if provided
  if (waitFor) {
    try { await page.waitForSelector(waitFor, { timeout: 10000 }) } catch { /* optional */ }
  }
  await page.waitForTimeout(2000)
  const filePath = `${outDir}/${name}.png`
  await page.screenshot({ path: filePath })
  console.log(`✅ ${name}.png`)
}

await shot('dashboard', '/dashboard',  'h1')
await shot('calendar',  '/calendar',   'table, [class*="grid"]')
await shot('tasks',     '/tasks',      'h1')
await shot('chat',      '/chat',       'h1')
await shot('clients',   '/clients',    'h1')
await shot('reports',   '/reports',    'h1')

await browser.close()

// Cleanup leftover temp file if any
const tmp = resolve(__dirname, '../public/_auth_bridge.html')
if (existsSync(tmp)) unlinkSync(tmp)

console.log('\n✅ All done — screenshots in public/screenshots/')
