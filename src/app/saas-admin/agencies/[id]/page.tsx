'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { db } from '@/lib/firebase/client'
import { doc, getDoc, collection, query, where, getDocs, updateDoc } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Agency, Subscription, SaasPlan, User } from '@/types'
import { AgencyStatusBadge } from '@/components/saas/AgencyStatusBadge'
import { auth } from '@/lib/firebase/client'
import { toast } from 'sonner'
import {
  Building2, Users, CreditCard, Mail, Phone, MapPin,
  ArrowLeft, RotateCcw, CheckCircle2, XCircle, Clock, Edit2, Save, ExternalLink, Loader2
} from 'lucide-react'
import Link from 'next/link'

const STATUS_OPTIONS: Array<{ value: Agency['status']; label: string }> = [
  { value: 'trial',     label: 'Essai' },
  { value: 'active',    label: 'Actif' },
  { value: 'suspended', label: 'Suspendu' },
  { value: 'expired',   label: 'Expiré' },
]

export default function AgencyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router  = useRouter()

  const [agency,       setAgency]       = useState<Agency | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [plan,         setPlan]         = useState<SaasPlan | null>(null)
  const [users,        setUsers]        = useState<User[]>([])
  const [plans,        setPlans]        = useState<SaasPlan[]>([])
  const [loading,      setLoading]      = useState(true)

  // Edition
  const [editStatus, setEditStatus] = useState(false)
  const [newStatus,  setNewStatus]  = useState<Agency['status']>('trial')

  // Reset password
  const [resetEmail,   setResetEmail]   = useState('')
  const [resetLoading, setResetLoading] = useState(false)

  // Impersonation
  const [impLoading, setImpLoading] = useState(false)

  useEffect(() => {
    async function load() {
      const [agencyDoc, plansSnap, usersSnap] = await Promise.all([
        getDoc(doc(db, COLLECTIONS.AGENCIES, id)),
        getDocs(collection(db, COLLECTIONS.PLANS)),
        getDocs(query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', id))),
      ])
      if (!agencyDoc.exists()) { router.push('/saas-admin/agencies'); return }

      const ag = convertDoc<Agency>(agencyDoc.id, agencyDoc.data())
      setAgency(ag)
      setNewStatus(ag.status)

      const allPlans = plansSnap.docs.map(d => convertDoc<SaasPlan>(d.id, d.data()))
      setPlans(allPlans)

      setUsers(usersSnap.docs.map(d => convertDoc<User>(d.id, d.data())))

      // Abonnement actif
      if (ag.subscription_id) {
        const subDoc = await getDoc(doc(db, COLLECTIONS.SUBSCRIPTIONS, ag.subscription_id))
        if (subDoc.exists()) {
          const sub = convertDoc<Subscription>(subDoc.id, subDoc.data())
          setSubscription(sub)
          const p = allPlans.find(pl => pl.id === sub.plan_id)
          if (p) setPlan(p)
        }
      }
      setLoading(false)
    }
    load()
  }, [id, router])

  async function saveStatus() {
    if (!agency) return
    await updateDoc(doc(db, COLLECTIONS.AGENCIES, id), { status: newStatus })
    setAgency(a => a ? { ...a, status: newStatus } : a)
    setEditStatus(false)
    toast.success('Statut mis à jour')
  }

  async function handleAssignSubscription(planId: string) {
    if (!agency) return
    const p = plans.find(pl => pl.id === planId)
    if (!p) return
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/saas/assign-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-firebase-token': token || '' },
        body: JSON.stringify({ agency_id: id, plan_id: planId }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      toast.success(`Formule "${p.name}" assignée`)
      // Reload
      window.location.reload()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function handleResetPassword() {
    if (!resetEmail) return
    setResetLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/saas/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-firebase-token': token || '' },
        body: JSON.stringify({ email: resetEmail }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      toast.success(`Email de réinitialisation envoyé à ${resetEmail}`)
      setResetEmail('')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setResetLoading(false)
    }
  }

  async function handleImpersonate() {
    setImpLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/saas/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-firebase-token': token || '' },
        body: JSON.stringify({ agency_id: id }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      const { customToken } = await res.json()
      window.open(`/auth/impersonate?ct=${encodeURIComponent(customToken)}`, '_blank')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setImpLoading(false)
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Chargement…</p>
    </div>
  )

  if (!agency) return null

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Link href="/saas-admin/agencies"
            className="p-2 rounded-lg"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold"
            style={{ background: 'var(--accent)' }}>
            {agency.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{agency.name}</h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>/{agency.slug}</p>
          </div>
        </div>
        <AgencyStatusBadge status={agency.status} />
      </div>

      <div className="grid grid-cols-3 gap-5">
        {/* Colonne principale */}
        <div className="col-span-2 space-y-5">

          {/* Infos */}
          <div className="rounded-xl p-5 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h2 className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Building2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Informations
            </h2>
            <div className="space-y-2">
              {[
                { icon: Mail,   label: 'Email',     value: agency.email },
                { icon: Phone,  label: 'Téléphone', value: agency.phone },
                { icon: MapPin, label: 'Adresse',   value: agency.address },
              ].filter(r => r.value).map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-center gap-3 text-sm">
                  <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <span style={{ color: 'var(--text-muted)' }}>{label} :</span>
                  <span style={{ color: 'var(--text-primary)' }}>{value}</span>
                </div>
              ))}
              <div className="flex items-center gap-3 text-sm">
                <Clock className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span style={{ color: 'var(--text-muted)' }}>Créée le :</span>
                <span style={{ color: 'var(--text-primary)' }}>
                  {new Date(agency.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
                </span>
              </div>
            </div>
          </div>

          {/* Statut */}
          <div className="rounded-xl p-5 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                Statut du compte
              </h2>
              {!editStatus && (
                <button onClick={() => setEditStatus(true)}
                  className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                  style={{ color: 'var(--accent)', background: 'var(--accent-light)' }}>
                  <Edit2 className="h-3 w-3" /> Modifier
                </button>
              )}
            </div>
            {editStatus ? (
              <div className="flex items-center gap-3">
                <select
                  value={newStatus}
                  onChange={e => setNewStatus(e.target.value as Agency['status'])}
                  className="flex-1 px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  {STATUS_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <button onClick={saveStatus}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white"
                  style={{ background: 'var(--accent)' }}>
                  <Save className="h-3.5 w-3.5" /> Sauvegarder
                </button>
                <button onClick={() => setEditStatus(false)}
                  className="px-3 py-2 rounded-lg text-sm"
                  style={{ color: 'var(--text-muted)', background: 'var(--bg-surface)' }}>
                  Annuler
                </button>
              </div>
            ) : (
              <AgencyStatusBadge status={agency.status} />
            )}
          </div>

          {/* Abonnement */}
          <div className="rounded-xl p-5 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h2 className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <CreditCard className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Abonnement
            </h2>
            {subscription && plan ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-4 py-3 rounded-lg"
                  style={{ background: 'var(--accent-light)' }}>
                  <div>
                    <p className="font-semibold text-sm" style={{ color: 'var(--accent)' }}>{plan.name}</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Du {new Date(subscription.start_date).toLocaleDateString('fr-FR')} au {new Date(subscription.end_date).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold" style={{ color: 'var(--accent)' }}>{subscription.price_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>TTC</p>
                  </div>
                </div>
                {new Date(subscription.end_date) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && (
                  <p className="text-xs text-orange-600 bg-orange-50 px-3 py-2 rounded-lg">
                    ⚠️ Expire dans {Math.ceil((new Date(subscription.end_date).getTime() - Date.now()) / (24 * 60 * 60 * 1000))} jours
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Aucun abonnement actif</p>
            )}

            {/* Assigner une formule */}
            {plans.length > 0 && (
              <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="text-xs font-medium mb-2" style={{ color: 'var(--text-muted)' }}>
                  {subscription ? 'Renouveler / changer de formule' : 'Assigner une formule'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {plans.filter(p => p.is_active).map(p => (
                    <button
                      key={p.id}
                      onClick={() => handleAssignSubscription(p.id)}
                      className="px-3 py-2 rounded-lg text-xs font-medium border transition-colors"
                      style={{
                        background: plan?.id === p.id ? 'var(--accent)' : 'var(--bg-surface)',
                        color:      plan?.id === p.id ? '#fff' : 'var(--text-secondary)',
                        borderColor: plan?.id === p.id ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      {p.name} — {p.is_trial ? 'Gratuit' : `${p.price_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA TTC`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Reset mot de passe */}
          <div className="rounded-xl p-5 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h2 className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <RotateCcw className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Réinitialiser un mot de passe
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Envoie un email de réinitialisation à l'utilisateur de votre choix.
            </p>
            <div className="flex gap-3">
              <select
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="">Sélectionner un utilisateur…</option>
                {users.map(u => (
                  <option key={u.id} value={u.email}>{u.full_name} ({u.email})</option>
                ))}
              </select>
              <button
                onClick={handleResetPassword}
                disabled={!resetEmail || resetLoading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ background: 'var(--accent)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {resetLoading ? 'Envoi…' : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>

        {/* Colonne utilisateurs */}
        <div className="space-y-5">
          <div className="rounded-xl overflow-hidden"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                Utilisateurs ({users.length})
              </span>
            </div>
            {users.length === 0 ? (
              <p className="p-4 text-xs" style={{ color: 'var(--text-muted)' }}>Aucun utilisateur</p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {users.map(u => (
                  <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ background: 'var(--accent)' }}>
                      {u.full_name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>{u.full_name}</p>
                      <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{u.role}</p>
                    </div>
                    {!u.is_active && (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Factures de cette agence */}
          <div className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Actions rapides</h3>

            {/* Accéder au dashboard client */}
            <button
              onClick={handleImpersonate}
              disabled={impLoading}
              className="flex items-center gap-2 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-white disabled:opacity-60 transition-opacity"
              style={{ background: 'linear-gradient(135deg, var(--accent), #7c3aed)' }}
            >
              {impLoading
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <ExternalLink className="h-3.5 w-3.5" />
              }
              Accéder au dashboard
            </button>

            <Link
              href={`/saas-admin/invoices/new?agency=${id}`}
              className="flex items-center gap-2 w-full px-3 py-2.5 rounded-lg text-sm font-medium border text-center justify-center"
              style={{ color: 'var(--accent)', borderColor: 'var(--accent)', background: 'var(--accent-light)' }}
            >
              Créer une facture
            </Link>
            <Link
              href={`/saas-admin/invoices?agency=${id}`}
              className="flex items-center gap-2 w-full px-3 py-2.5 rounded-lg text-sm font-medium border text-center justify-center"
              style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}
            >
              Voir les factures
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
