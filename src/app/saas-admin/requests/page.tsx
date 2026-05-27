'use client'
import { useEffect, useState } from 'react'
import { db } from '@/lib/firebase/client'
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { AgencyRequest } from '@/types'
import { convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { toast } from 'sonner'
import {
  Inbox, Check, X, ChevronDown, ChevronUp,
  Clock, CheckCircle2, XCircle, ExternalLink, Filter,
} from 'lucide-react'

type FilterStatus = 'pending' | 'approved' | 'rejected' | 'all'

function StatusBadge({ status }: { status: AgencyRequest['status'] }) {
  const map = {
    pending:  { label: 'En attente', color: '#f59e0b', bg: '#f59e0b20' },
    approved: { label: 'Approuvée',  color: '#22c55e', bg: '#22c55e20' },
    rejected: { label: 'Rejetée',    color: '#ef4444', bg: '#ef444420' },
  }
  const s = map[status]
  return (
    <span className="text-xs px-2 py-0.5 rounded-full font-semibold" style={{ color: s.color, background: s.bg }}>
      {s.label}
    </span>
  )
}

function RequestRow({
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
  const isPending = request.status === 'pending'

  return (
    <div
      className="rounded-xl overflow-hidden transition-all"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
    >
      {/* Main row */}
      <div className="flex items-center gap-3 px-5 py-4">
        {/* Avatar */}
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0"
          style={{ background: 'var(--accent)' }}
        >
          {request.agency_name.charAt(0).toUpperCase()}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
              {request.agency_name}
            </p>
            <StatusBadge status={request.status} />
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{ background: 'var(--bg-base)', color: 'var(--text-muted)' }}
            >
              {request.plan_name}
            </span>
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {request.ceo_name} · {request.ceo_email}
          </p>
        </div>

        {/* Date + expand */}
        <div className="flex items-center gap-3 shrink-0">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {new Date(request.created_at).toLocaleDateString('fr-FR')}
          </p>
          <button onClick={() => setExpanded(v => !v)} style={{ color: 'var(--text-muted)' }}>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded */}
      {expanded && (
        <div className="px-5 pb-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 mt-3 text-sm">
            <div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Email agence</span>
              <p style={{ color: 'var(--text-secondary)' }}>{request.email}</p>
            </div>
            {request.phone && (
              <div>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Téléphone</span>
                <p style={{ color: 'var(--text-secondary)' }}>{request.phone}</p>
              </div>
            )}
            {request.address && (
              <div className="col-span-2">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Adresse</span>
                <p style={{ color: 'var(--text-secondary)' }}>{request.address}</p>
              </div>
            )}
            {request.message && (
              <div className="col-span-2">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Message</span>
                <p
                  className="mt-1 p-2 rounded-lg text-xs"
                  style={{ background: 'var(--bg-base)', color: 'var(--text-secondary)' }}
                >
                  {request.message}
                </p>
              </div>
            )}
            {request.reviewed_at && (
              <div className="col-span-2">
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Traité le {new Date(request.reviewed_at).toLocaleDateString('fr-FR')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions — only for pending */}
      {isPending && (
        <div className="flex items-center gap-2 px-5 py-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            onClick={async () => { setProcessing(true); await onApprove(request.id); setProcessing(false) }}
            disabled={processing}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-all"
            style={{ background: processing ? 'var(--bg-base)' : '#22c55e', opacity: processing ? 0.6 : 1 }}
          >
            <Check className="h-3.5 w-3.5" /> Approuver
          </button>
          <button
            onClick={async () => { setProcessing(true); await onReject(request.id); setProcessing(false) }}
            disabled={processing}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
            style={{
              background: 'var(--bg-base)',
              color: processing ? 'var(--text-muted)' : '#ef4444',
              border: '1px solid',
              borderColor: processing ? 'var(--border-subtle)' : '#ef444440',
            }}
          >
            <X className="h-3.5 w-3.5" /> Rejeter
          </button>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function RequestsPage() {
  const { user, firebaseUid } = useAuthStore()
  const [requests, setRequests] = useState<AgencyRequest[]>([])
  const [filter, setFilter] = useState<FilterStatus>('pending')
  const [loading, setLoading] = useState(true)

  // Approval result modal
  const [approvalResult, setApprovalResult] = useState<{
    agencyName: string
    ceoEmail: string
    tempPassword?: string
    passwordResetLink?: string
  } | null>(null)

  useEffect(() => {
    // Listen to ALL requests (we filter client-side for UI tabs)
    const unsub = onSnapshot(
      query(collection(db, COLLECTIONS.AGENCY_REQUESTS)),
      snap => {
        setRequests(
          snap.docs
            .map(d => convertDoc<AgencyRequest>(d.id, d.data()))
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        )
        setLoading(false)
      }
    )
    return unsub
  }, [])

  async function handleApprove(requestId: string) {
    const request = requests.find(r => r.id === requestId)
    const reviewerId = firebaseUid ?? user?.id
    if (!request) { toast.error('Demande introuvable'); return }
    if (!reviewerId) { toast.error('Session expirée — veuillez vous reconnecter'); return }
    try {
      const res = await fetch('/api/saas/handle-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, action: 'approve', reviewedBy: reviewerId }),
      })
      const data = await res.json()
      if (!res.ok) {
        console.error('[approve]', data)
        toast.error(`Erreur : ${data.details ?? data.error ?? res.status}`)
        return
      }
      toast.success(`"${request.agency_name}" approuvée !`)
      setApprovalResult({
        agencyName: request.agency_name,
        ceoEmail: request.ceo_email,
        tempPassword: data.tempPassword,
        passwordResetLink: data.passwordResetLink,
      })
    } catch (e: any) { toast.error(`Erreur réseau : ${e?.message ?? e}`) }
  }

  async function handleReject(requestId: string) {
    const request = requests.find(r => r.id === requestId)
    const reviewerId = firebaseUid ?? user?.id
    if (!request) { toast.error('Demande introuvable'); return }
    if (!reviewerId) { toast.error('Session expirée — veuillez vous reconnecter'); return }
    try {
      const res = await fetch('/api/saas/handle-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, action: 'reject', reviewedBy: reviewerId }),
      })
      const data = await res.json()
      if (!res.ok) {
        console.error('[reject]', data)
        toast.error(`Erreur : ${data.details ?? data.error ?? res.status}`)
        return
      }
      toast.success(`Demande de "${request.agency_name}" rejetée.`)
    } catch (e: any) { toast.error(`Erreur réseau : ${e?.message ?? e}`) }
  }

  const FILTERS: { value: FilterStatus; label: string; icon: React.ElementType }[] = [
    { value: 'pending',  label: 'En attente', icon: Clock },
    { value: 'approved', label: 'Approuvées', icon: CheckCircle2 },
    { value: 'rejected', label: 'Rejetées',   icon: XCircle },
    { value: 'all',      label: 'Toutes',     icon: Filter },
  ]

  const counts = {
    pending:  requests.filter(r => r.status === 'pending').length,
    approved: requests.filter(r => r.status === 'approved').length,
    rejected: requests.filter(r => r.status === 'rejected').length,
    all:      requests.length,
  }

  const visible = filter === 'all' ? requests : requests.filter(r => r.status === filter)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Demandes d'accès</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Gérez les demandes de création d'agence
          </p>
        </div>
        {counts.pending > 0 && (
          <span
            className="text-sm font-bold text-white px-3 py-1.5 rounded-full"
            style={{ background: 'var(--accent)' }}
          >
            {counts.pending} en attente
          </span>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {FILTERS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: filter === value ? 'var(--accent)' : 'var(--bg-elevated)',
              color:      filter === value ? '#fff'          : 'var(--text-secondary)',
              border: '1px solid',
              borderColor: filter === value ? 'var(--accent)' : 'var(--border-subtle)',
            }}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
            <span
              className="text-xs px-1.5 py-0.5 rounded-full font-bold"
              style={{
                background: filter === value ? 'rgba(255,255,255,0.25)' : 'var(--bg-base)',
                color: filter === value ? '#fff' : 'var(--text-muted)',
              }}
            >
              {counts[value]}
            </span>
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--accent)' }} />
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-xl" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <Inbox className="h-12 w-12 mb-3 opacity-30" style={{ color: 'var(--text-muted)' }} />
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {filter === 'pending' ? 'Aucune demande en attente' : 'Aucune demande'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(req => (
            <RequestRow
              key={req.id}
              request={req}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          ))}
        </div>
      )}

      {/* Approval modal */}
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
                <CheckCircle2 className="h-5 w-5" style={{ color: '#22c55e' }} />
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
                  <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>À communiquer au CEO — il pourra le changer à la connexion.</p>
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
