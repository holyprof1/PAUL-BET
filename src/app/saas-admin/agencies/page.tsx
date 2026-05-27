'use client'
import { useEffect, useState } from 'react'
import { db, auth } from '@/lib/firebase/client'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Agency } from '@/types'
import { AgencyStatusBadge } from '@/components/saas/AgencyStatusBadge'
import { Building2, Plus, Search, ExternalLink, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'

export default function AgenciesPage() {
  const [agencies,    setAgencies]    = useState<Agency[]>([])
  const [search,      setSearch]      = useState('')
  const [loading,     setLoading]     = useState(true)
  const [impLoadingId, setImpLoadingId] = useState<string | null>(null)

  useEffect(() => {
    getDocs(query(collection(db, COLLECTIONS.AGENCIES), orderBy('created_at', 'desc')))
      .then(snap => {
        setAgencies(snap.docs.map(d => convertDoc<Agency>(d.id, d.data())))
        setLoading(false)
      })
  }, [])

  const filtered = agencies.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) ||
    a.email.toLowerCase().includes(search.toLowerCase()) ||
    a.slug.toLowerCase().includes(search.toLowerCase())
  )

  async function handleImpersonate(agencyId: string) {
    setImpLoadingId(agencyId)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/saas/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-firebase-token': token || '' },
        body: JSON.stringify({ agency_id: agencyId }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      const { customToken } = await res.json()
      window.open(`/auth/impersonate?ct=${encodeURIComponent(customToken)}`, '_blank')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setImpLoadingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Agences</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {agencies.length} agence{agencies.length > 1 ? 's' : ''} enregistrée{agencies.length > 1 ? 's' : ''}
          </p>
        </div>
        <Link
          href="/saas-admin/agencies/new"
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
          style={{ background: 'var(--accent)' }}
        >
          <Plus className="h-4 w-4" />
          Nouvelle agence
        </Link>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: 'var(--text-muted)' }} />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher par nom, email, slug…"
          className="w-full pl-9 pr-4 py-2.5 rounded-xl text-sm outline-none"
          style={{
            background:   'var(--bg-elevated)',
            border:       '1px solid var(--border-subtle)',
            color:        'var(--text-primary)',
          }}
        />
      </div>

      {/* Table */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
        {/* Header */}
        <div className="grid grid-cols-12 gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-wide border-b"
          style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}>
          <div className="col-span-3">Agence</div>
          <div className="col-span-3">Email</div>
          <div className="col-span-2">Statut</div>
          <div className="col-span-2">Créée le</div>
          <div className="col-span-2" />
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>Chargement…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Building2 className="h-10 w-10 mx-auto mb-3 opacity-30" style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {search ? 'Aucun résultat pour cette recherche' : 'Aucune agence enregistrée'}
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filtered.map(agency => (
              <div key={agency.id}
                className="grid grid-cols-12 gap-4 items-center px-5 py-3.5 hover:bg-white/5 transition-colors">
                <div className="col-span-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ background: 'var(--accent)' }}>
                    {agency.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{agency.name}</p>
                    <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>/{agency.slug}</p>
                  </div>
                </div>
                <div className="col-span-3 text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                  {agency.email}
                </div>
                <div className="col-span-2">
                  <AgencyStatusBadge status={agency.status} />
                </div>
                <div className="col-span-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(agency.created_at).toLocaleDateString('fr-FR')}
                </div>
                <div className="col-span-2 flex items-center justify-end gap-2">
                  {/* Accéder au dashboard */}
                  <button
                    onClick={() => handleImpersonate(agency.id)}
                    disabled={impLoadingId === agency.id}
                    title="Accéder au dashboard de cette agence"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50 transition-opacity"
                    style={{ background: 'linear-gradient(135deg, var(--accent), #7c3aed)' }}
                  >
                    {impLoadingId === agency.id
                      ? <Loader2 className="h-3 w-3 animate-spin" />
                      : <ExternalLink className="h-3 w-3" />
                    }
                    Dashboard
                  </button>
                  <Link
                    href={`/saas-admin/agencies/${agency.id}`}
                    className="text-xs font-medium whitespace-nowrap"
                    style={{ color: 'var(--accent)' }}
                  >
                    Gérer →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
