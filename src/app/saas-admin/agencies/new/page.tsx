'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { auth } from '@/lib/firebase/client'
import { toast } from 'sonner'
import { Building2, User, Mail, Phone, MapPin, Link2, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export default function NewAgencyPage() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    // Agence
    name:    '',
    slug:    '',
    email:   '',
    phone:   '',
    address: '',
    // CEO
    ceo_name:     '',
    ceo_email:    '',
    ceo_password: '',
  })

  function handleChange(k: string, v: string) {
    setForm(f => ({ ...f, [k]: v }))
    // Auto-générer le slug depuis le nom
    if (k === 'name') {
      const slug = v.toLowerCase()
        .replace(/[éèêë]/g, 'e').replace(/[àâ]/g, 'a').replace(/[îï]/g, 'i')
        .replace(/[ôö]/g, 'o').replace(/[ùûü]/g, 'u').replace(/[ç]/g, 'c')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      setForm(f => ({ ...f, slug }))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name || !form.email || !form.ceo_email || !form.ceo_password) {
      toast.error('Remplissez tous les champs obligatoires')
      return
    }
    setSaving(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/saas/create-agency', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-firebase-token': token || '',
        },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erreur création')
      toast.success(`Agence "${form.name}" créée avec succès`)
      router.push(`/saas-admin/agencies/${data.agencyId}`)
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/saas-admin/agencies"
          className="p-2 rounded-lg transition-colors"
          style={{ color: 'var(--text-muted)', background: 'var(--bg-elevated)' }}>
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Nouvelle agence
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Créer un espace pour une nouvelle agence cliente
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Informations agence */}
        <section className="rounded-xl p-5 space-y-4"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              Informations de l'agence
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Nom de l'agence *
              </label>
              <input
                value={form.name}
                onChange={e => handleChange('name', e.target.value)}
                placeholder="Agence Créative Paris"
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Slug (URL) *
              </label>
              <div className="flex items-center rounded-lg overflow-hidden"
                style={{ border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
                <span className="px-3 py-2.5 text-sm border-r" style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  /
                </span>
                <input
                  value={form.slug}
                  onChange={e => handleChange('slug', e.target.value)}
                  placeholder="agence-creative-paris"
                  required
                  className="flex-1 px-3 py-2.5 text-sm outline-none bg-transparent"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Email facturation *
              </label>
              <input
                type="email"
                value={form.email}
                onChange={e => handleChange('email', e.target.value)}
                placeholder="compta@agence.com"
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Téléphone
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={e => handleChange('phone', e.target.value)}
                placeholder="+33 6 00 00 00 00"
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Adresse
              </label>
              <input
                value={form.address}
                onChange={e => handleChange('address', e.target.value)}
                placeholder="12 rue de la Paix, 75001 Paris"
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>
        </section>

        {/* Compte CEO */}
        <section className="rounded-xl p-5 space-y-4"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center gap-2 mb-1">
            <User className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              Compte CEO (accès admin agence)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Nom complet *
              </label>
              <input
                value={form.ceo_name}
                onChange={e => handleChange('ceo_name', e.target.value)}
                placeholder="Jean Dupont"
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Email *
              </label>
              <input
                type="email"
                value={form.ceo_email}
                onChange={e => handleChange('ceo_email', e.target.value)}
                placeholder="jean@agence.com"
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Mot de passe provisoire *
              </label>
              <input
                type="password"
                value={form.ceo_password}
                onChange={e => handleChange('ceo_password', e.target.value)}
                placeholder="Min. 8 caractères"
                minLength={8}
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <p className="text-xs px-3 py-2 rounded-lg" style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
            Le CEO pourra inviter ses collaborateurs depuis son espace /admin une fois connecté.
          </p>
        </section>

        {/* Actions */}
        <div className="flex items-center justify-between pt-2">
          <Link href="/saas-admin/agencies"
            className="px-4 py-2.5 rounded-lg text-sm font-medium"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            Annuler
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: 'var(--accent)' }}
          >
            {saving ? 'Création…' : 'Créer l\'agence'}
          </button>
        </div>
      </form>
    </div>
  )
}
