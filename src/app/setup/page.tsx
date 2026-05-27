'use client'
import { useState } from 'react'
import { auth } from '@/lib/firebase/client'

export default function SetupPage() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function handleBootstrap() {
    setStatus('loading')
    try {
      // Attendre que Firebase Auth restaure la session
      const user = await new Promise<import('firebase/auth').User | null>(resolve => {
        const { onAuthStateChanged } = require('firebase/auth')
        const unsub = onAuthStateChanged(auth, (u: import('firebase/auth').User | null) => {
          unsub()
          resolve(u)
        })
      })
      if (!user) {
        setStatus('error')
        setMessage('Vous devez être connecté. Allez d\'abord sur /auth/login')
        return
      }
      const token = await user.getIdToken()
      const res = await fetch('/api/admin/bootstrap-ceo', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token },
      })
      const data = await res.json()
      if (data.success) {
        setStatus('success')
        setMessage('CEO configuré ! Redirection...')
        setTimeout(() => { window.location.href = '/dashboard' }, 1500)
      } else {
        setStatus('error')
        setMessage(data.error || 'Erreur inconnue')
      }
    } catch (err: any) {
      setStatus('error')
      setMessage(err.message || 'Erreur')
    }
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md text-center">
        <div className="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center mx-auto mb-4">
          <span className="text-white font-bold text-2xl">A</span>
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">Configuration initiale</h1>
        <p className="text-gray-500 text-sm mb-6">
          Définit votre compte comme CEO de l'agence.<br />
          Cette action n'est possible que si aucun CEO n'existe encore.
        </p>

        {status === 'idle' && (
          <button
            onClick={handleBootstrap}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors"
          >
            Me définir comme CEO
          </button>
        )}

        {status === 'loading' && (
          <div className="text-blue-600 font-medium">Configuration en cours…</div>
        )}

        {status === 'success' && (
          <div className="text-green-600 font-semibold text-lg">✅ {message}</div>
        )}

        {status === 'error' && (
          <div>
            <div className="text-red-600 font-medium mb-4">❌ {message}</div>
            <button
              onClick={() => setStatus('idle')}
              className="text-sm text-gray-500 underline"
            >
              Réessayer
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
