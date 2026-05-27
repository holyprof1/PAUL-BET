'use client'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { signInWithCustomToken } from 'firebase/auth'
import { auth } from '@/lib/firebase/client'
import { Loader2, ShieldAlert } from 'lucide-react'

/**
 * Page d'impersonation — ouverte dans un nouvel onglet par le SaaS admin.
 * Reçoit un custom token Firebase via query param `ct`, signe avec,
 * puis redirige vers /dashboard.
 */
export default function ImpersonatePage() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('Connexion en cours…')

  useEffect(() => {
    const ct = searchParams.get('ct')
    if (!ct) {
      setError('Token manquant')
      return
    }

    setStatus('Authentification…')
    signInWithCustomToken(auth, ct)
      .then(() => {
        setStatus('Redirection vers le dashboard…')
        router.replace('/dashboard')
      })
      .catch(err => {
        console.error('[impersonate]', err)
        setError(err.message || 'Erreur d\'authentification')
      })
  }, [searchParams, router])

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center"
        style={{ background: 'var(--bg-surface)' }}>
        <div className="text-center space-y-3 max-w-sm">
          <ShieldAlert className="h-10 w-10 mx-auto text-red-400" />
          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            Accès refusé
          </p>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{error}</p>
          <button
            onClick={() => window.close()}
            className="mt-4 px-4 py-2 rounded-lg text-sm"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
          >
            Fermer cet onglet
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center"
      style={{ background: 'var(--bg-surface)' }}>
      <div className="text-center space-y-3">
        <Loader2 className="h-8 w-8 mx-auto animate-spin" style={{ color: 'var(--accent)' }} />
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{status}</p>
      </div>
    </div>
  )
}
