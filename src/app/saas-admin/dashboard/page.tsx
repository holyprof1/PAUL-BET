'use client'
import { useEffect, useState } from 'react'
import { db } from '@/lib/firebase/client'
import { collection, getDocs, query, where, doc, updateDoc } from 'firebase/firestore'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { Agency, Subscription, AgencyRequest } from '@/types'
import { convertDoc } from '@/lib/firebase/collections'
import { AgencyStatusBadge } from '@/components/saas/AgencyStatusBadge'
import {
  Building2, CheckCircle, AlertTriangle, Clock, Users,
  Inbox, X, Check, ChevronDown, ChevronUp, ExternalLink,
} from 'lucide-react'
import Link from 'next/link'
import { useAuthStore } from '@/store/useAuthStore'
import { toast } from 'sonner'

// ── Request card ───────────────────────────────────────────────────────────────
function RequestCard({
  request,
  onApprove,
  onReject,
}: {
  request: AgencyRequest
  onApprove: (id: string) => void
  onReject:  (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [processing, setProcessing] = useState(false)

  async function approve() {
    setProcessing(true)
    await onApprove(request.id)
    setProcessing(false)
  }

  async function reject() {
    setProcessing(true)
    await onReject(request.id)
    setProcessing(false)
  }

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
    >
      {/* Header row */}
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
            style={{ background: 'var(--accent)' }}
          >
            {request.agency_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
              {request.agency_name}
            </p>
            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
              {request.ceo_name} · {request.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-3">
          <span
            className="text-xs px-2 py-1 rounded-full font-semibold"
            style={{ background: 'var(--accent)20', color: 'var(--accent)' }}
          >
            {request.plan_name}
          </span>
          <span
            className="text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            {new Date(request.created_at).toLocaleDateString('fr-FR')}
          </span>
          <button
            onClick={() => setExpanded(v => !v)}
            className="p-1 rounded-lg transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div
          className="px-5 pb-4 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
            <div>
              <span style={{ color: 'var(--text-muted)' }}>CEO Email</span>
              <p style={{ color: 'var(--text-secondary)' }}>{request.ceo_email}</p>
            </div>
            {request.phone && (
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Téléphone</span>
                <p style={{ color: 'var(--text-secondary)' }}>{request.phone}</p>
              </div>
            )}
            {request.address && (
              <div className="col-span-2">
                <span style={{ color: 'var(--text-muted)' }}>Adresse</span>
                <p style={{ color: 'var(--text-secondary)' }}>{request.address}</p>
              </div>
            )}
            {request.message && (
              <div className="col-span-2">
                <span style={{ color: 'var(--text-muted)' }}>Message</span>
                <p
                  className="mt-1 p-2 rounded-lg text-xs"
                  style={{ background: 'var(--bg-base)', color: 'var(--text-secondary)' }}
                >
                  {request.message}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div
        className="flex items-center gap-2 px-5 py-3 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          onClick={approve}
          disabled={processing}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-all"
          style={{
            background: processing ? 'var(--bg-base)' : '#22c55e',
            opacity: processing ? 0.6 : 1,
          }}
        >
          <Check className="h-3.5 w-3.5" />
          Approuver
        </button>
        <button
          onClick={reject}
          disabled={processing}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
          style={{
            background: 'var(--bg-base)',
            color: processing ? 'var(--text-muted)' : '#ef4444',
            border: '1px solid',
            borderColor: processing ? 'var(--border-subtle)' : '#ef444440',
          }}
        >
          <X className="h-3.5 w-3.5" />
          Rejeter
        </button>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SaasDashboardPage() {
  const { user } = useAuthStore()

  const [agencies,      setAgencies]      = useState<Agency[]>([])
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [requests,      setRequests]      = useState<AgencyRequest[]>([])
  const [loading,       setLoading]       = useState(true)

  // Modal state for approval result
  const [approvalResult, setApprovalResult] = useState<{
    agencyName: string
    ceoEmail: string
    tempPassword?: string
    passwordResetLink?: string
  } | null>(null)

  useEffect(() => {
    async function load() {
      const [aSnap, sSnap, rSnap] = await Promise.all([
        getDocs(collection(db, COLLECTIONS.AGENCIES)),
        getDocs(query(collection(db, COLLECTIONS.SUBSCRIPTIONS), where('status', '==', 'active'))),
        getDocs(query(collection(db, COLLECTIONS.AGENCY_REQUESTS), where('status', '==', 'pending'))),
      ])
      setAgencies(aSnap.docs.map(d => convertDoc<Agency>(d.id, d.data())))
      setSubscriptions(sSnap.docs.map(d => convertDoc<Subscription>(d.id, d.data())))
      setRequests(rSnap.docs.map(d => convertDoc<AgencyRequest>(d.id, d.data()))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()))
      setLoading(false)
    }
    load()
  }, [])

  async function handleApprove(requestId: string) {
    const request = requests.find(r => r.id === requestId)
    if (!request || !user) return

    try {
      const res = await fetch('/api/saas/handle-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          action: 'approve',
          reviewedBy: user.id,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error ?? 'Erreur lors de l\'approbation')
        return
      }

      // Remove from pending list
      setRequests(prev => prev.filter(r => r.id !== requestId))

      // Add to agencies list
      setAgencies(prev => [
        ...prev,
        {
          id: data.agencyId,
          name: request.agency_name,
          slug: request.slug,
          email: request.email,
          status: 'active',
          created_at: new Date().toISOString(),
          created_by: user.id,
        } as Agency,
      ])

      // Show result modal
      setApprovalResult({
        agencyName: request.agency_name,
        ceoEmail: request.ceo_email,
        tempPassword: data.tempPassword,
        passwordResetLink: data.passwordResetLink,
      })

      toast.success(`Agence "${request.agency_name}" approuvée !`)
    } catch (err) {
      console.error(err)
      toast.error('Erreur réseau')
    }
  }

  async function handleReject(requestId: string) {
    const request = requests.find(r => r.id === requestId)
    if (!request || !user) return

    try {
      const res = await fetch('/api/saas/handle-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          action: 'reject',
          reviewedBy: user.id,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        toast.error(data.error ?? 'Erreur lors du rejet')
        return
      }

      setRequests(prev => prev.filter(r => r.id !== requestId))
      toast.success(`Demande de "${request.agency_name}" rejetée.`)
    } catch (err) {
      console.error(err)
      toast.error('Erreur réseau')
    }
  }

  const today    = new Date().toISOString().split('T')[0]
  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  const byStatus = {
    active:    agencies.filter(a => a.status === 'active').length,
    trial:     agencies.filter(a => a.status === 'trial').length,
    suspended: agencies.filter(a => a.status === 'suspended').length,
    expired:   agencies.filter(a => a.status === 'expired').length,
  }

  const expiringsSoon = subscriptions.filter(s => s.end_date >= today && s.end_date <= in30Days)

  const kpis = [
    { label: 'Total agences',    value: agencies.length,      icon: Building2,    color: '#6366f1' },
    { label: 'Agences actives',  value: byStatus.active,      icon: CheckCircle,  color: '#22c55e' },
    { label: 'En essai',         value: byStatus.trial,       icon: Clock,        color: '#f59e0b' },
    { label: 'Demandes en attente', value: requests.length,   icon: Inbox,        color: '#a855f7' },
  ]

  const recentAgencies = [...agencies]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6)

  return (
    <div className="space-y-6">
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Dashboard</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
          Vue d'ensemble de la plateforme Magnet Technology
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(({ label, value, icon: Icon, color }) => (
          <div
            key={label}
            className="rounded-xl p-5 flex items-center gap-4"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: color + '20' }}
            >
              <Icon className="h-5 w-5" style={{ color }} />
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {loading ? '—' : value}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Pending requests ── */}
      {(loading || requests.length > 0) && (
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: 'var(--bg-elevated)', border: '2px solid var(--accent)40' }}
        >
          <div
            className="flex items-center justify-between px-5 py-4 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <Inbox className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                Demandes en attente
              </span>
              {requests.length > 0 && (
                <span
                  className="text-xs px-2 py-0.5 rounded-full font-bold text-white"
                  style={{ background: 'var(--accent)' }}
                >
                  {requests.length}
                </span>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Chargement…
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {requests.map(req => (
                <RequestCard
                  key={req.id}
                  request={req}
                  onApprove={handleApprove}
                  onReject={handleReject}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Recent agencies ── */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              Agences récentes
            </span>
          </div>
          <Link
            href="/saas-admin/agencies"
            className="text-xs font-medium"
            style={{ color: 'var(--accent)' }}
          >
            Voir tout →
          </Link>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Chargement…
          </div>
        ) : recentAgencies.length === 0 ? (
          <div className="p-8 text-center">
            <Building2 className="h-10 w-10 mx-auto mb-3 opacity-30" style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Aucune agence pour l'instant</p>
            <Link
              href="/saas-admin/agencies/new"
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white"
              style={{ background: 'var(--accent)' }}
            >
              Créer la première agence
            </Link>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {recentAgencies.map(agency => (
              <Link
                key={agency.id}
                href={`/saas-admin/agencies/${agency.id}`}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ background: 'var(--accent)' }}
                  >
                    {agency.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{agency.name}</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{agency.email}</p>
                  </div>
                </div>
                <AgencyStatusBadge status={agency.status} />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* ── Expiring soon ── */}
      {expiringsSoon.length > 0 && (
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: '#fff7ed', border: '1px solid #fed7aa' }}
        >
          <div
            className="flex items-center gap-2 px-5 py-4 border-b"
            style={{ borderColor: '#fed7aa' }}
          >
            <AlertTriangle className="h-4 w-4 text-orange-500" />
            <span className="font-semibold text-sm text-orange-800">
              Abonnements expirant dans 30 jours ({expiringsSoon.length})
            </span>
          </div>
          <div className="divide-y divide-orange-100">
            {expiringsSoon.map(sub => (
              <div key={sub.id} className="flex items-center justify-between px-5 py-3">
                <p className="text-sm font-medium text-orange-900">{sub.agency_name}</p>
                <p className="text-xs text-orange-600">
                  Expire le {new Date(sub.end_date).toLocaleDateString('fr-FR')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Approval result modal ── */}
      {approvalResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.7)' }}
          onClick={() => setApprovalResult(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-6"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: '#22c55e20' }}>
                <CheckCircle className="h-5 w-5" style={{ color: '#22c55e' }} />
              </div>
              <div>
                <h3 className="font-bold" style={{ color: 'var(--text-primary)' }}>Agence approuvée !</h3>
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{approvalResult.agencyName}</p>
              </div>
            </div>

            <div className="space-y-3 mb-5">
              <div className="p-3 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>Email CEO</p>
                <p className="text-sm font-mono" style={{ color: 'var(--text-primary)' }}>{approvalResult.ceoEmail}</p>
              </div>

              {approvalResult.tempPassword && (
                <div className="p-3 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>Mot de passe temporaire</p>
                  <p className="text-sm font-mono" style={{ color: 'var(--accent)' }}>{approvalResult.tempPassword}</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>À communiquer au CEO — valable jusqu'au premier changement.</p>
                </div>
              )}

              {approvalResult.passwordResetLink && (
                <div className="p-3 rounded-xl" style={{ background: 'var(--bg-elevated)' }}>
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>Lien de réinitialisation</p>
                  <a
                    href={approvalResult.passwordResetLink}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs flex items-center gap-1 break-all"
                    style={{ color: 'var(--accent)' }}
                  >
                    Ouvrir le lien <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
              )}
            </div>

            <button
              onClick={() => setApprovalResult(null)}
              className="w-full py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ background: 'var(--accent)' }}
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
