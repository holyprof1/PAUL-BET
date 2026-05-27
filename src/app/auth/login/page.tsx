'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

export default function LoginPage() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const router = useRouter()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password)

      // Store session cookie for proxy
      const token = await cred.user.getIdToken()
      document.cookie = `firebase-session=${token}; path=/; max-age=3600`

      // Vérifier si c'est un admin SaaS Magnet Technology
      let isSaasAdmin = false
      try {
        const saasDoc = await getDoc(doc(db, COLLECTIONS.SAAS_ADMINS, cred.user.uid))
        isSaasAdmin = saasDoc.exists()
        console.log('[login] uid:', cred.user.uid, '| saasDoc.exists:', isSaasAdmin)
      } catch (err) {
        console.error('[login] Erreur lecture saas_admins:', err)
      }

      if (isSaasAdmin) {
        window.location.href = '/saas-admin/dashboard'
      } else {
        window.location.href = '/dashboard'
      }
    } catch {
      toast.error('Email ou mot de passe incorrect')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-base)' }}>
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4" style={{ backgroundColor: 'var(--accent)', boxShadow: '0 8px 24px var(--accent-glow)' }}>
            <span className="text-white font-bold text-2xl">M</span>
          </div>
          <h1 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>Magnet Technology</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>Agency Task Manager</p>
        </div>

        <div className="rounded-2xl p-8" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-lg)' }}>
          <h2 className="text-xl font-semibold mb-6" style={{ color: 'var(--text-primary)' }}>Connexion</h2>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Email</label>
              <Input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="votre@email.com"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Mot de passe</label>
              <Input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
              style={{ backgroundColor: 'var(--accent)', boxShadow: loading ? 'none' : '0 4px 16px var(--accent-glow)', opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Connexion en cours...' : 'Se connecter'}
            </button>
          </form>
        </div>

        <div className="text-center mt-6 space-y-2">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Pas encore client ?{' '}
            <a href="/signup" style={{ color: 'var(--accent)', fontWeight: 600 }}>
              Créer une agence
            </a>
          </p>
          <a href="/" className="text-xs" style={{ color: 'var(--text-muted)' }}>
            ← Retour à l'accueil
          </a>
        </div>
      </div>
    </div>
  )
}
