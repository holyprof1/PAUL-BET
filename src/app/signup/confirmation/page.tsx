'use client'
import { CheckCircle, Clock, Mail, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export default function SignupConfirmationPage() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ background: 'var(--bg-base)' }}
    >
      {/* Card */}
      <div
        className="w-full max-w-lg rounded-2xl p-10 text-center"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Icon */}
        <div
          className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
          style={{ background: '#22c55e20' }}
        >
          <CheckCircle className="h-10 w-10" style={{ color: '#22c55e' }} />
        </div>

        <h1 className="text-2xl font-black mb-3" style={{ color: 'var(--text-primary)' }}>
          Demande envoyée !
        </h1>
        <p className="text-sm leading-relaxed mb-8" style={{ color: 'var(--text-muted)' }}>
          Votre demande d'accès a bien été reçue par l'équipe Magnet Technology.
          Nous allons l'examiner et créer votre espace agence sous 24 heures.
        </p>

        {/* Steps */}
        <div className="space-y-3 mb-8 text-left">
          <div
            className="flex items-start gap-3 p-3 rounded-xl"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white mt-0.5"
              style={{ background: 'var(--accent)' }}
            >
              1
            </div>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Examen de votre demande
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Notre équipe vérifie vos informations et valide votre demande.
              </p>
            </div>
          </div>

          <div
            className="flex items-start gap-3 p-3 rounded-xl"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white mt-0.5"
              style={{ background: 'var(--accent)' }}
            >
              2
            </div>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Création de votre espace
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Votre agence et votre compte CEO sont configurés automatiquement.
              </p>
            </div>
          </div>

          <div
            className="flex items-start gap-3 p-3 rounded-xl"
            style={{ background: 'var(--bg-elevated)' }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
              style={{ background: '#22c55e20', color: '#22c55e' }}
            >
              <Mail className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Email de connexion
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Vous recevrez vos identifiants par email pour vous connecter.
              </p>
            </div>
          </div>
        </div>

        {/* Delay notice */}
        <div
          className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl mb-8"
          style={{ background: 'var(--bg-elevated)' }}
        >
          <Clock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Délai de traitement estimé :{' '}
            <strong style={{ color: 'var(--text-primary)' }}>moins de 24 heures</strong>
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          <ArrowLeft className="h-4 w-4" /> Retour à l'accueil
        </Link>
      </div>

      {/* Footer note */}
      <p className="mt-6 text-xs" style={{ color: 'var(--text-muted)' }}>
        Une question ? Contactez-nous à{' '}
        <a
          href="mailto:contact@magnet-techci.com"
          style={{ color: 'var(--accent)' }}
        >
          contact@magnet-techci.com
        </a>
      </p>
    </div>
  )
}
