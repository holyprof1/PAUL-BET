'use client'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { db } from '@/lib/firebase/client'
import { collection, getDocs, query, orderBy, addDoc, getDoc, doc } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Agency, InvoiceItem, SaasPlan } from '@/types'
import { auth } from '@/lib/firebase/client'
import { toast } from 'sonner'
import { Plus, Trash2, ArrowLeft, Zap } from 'lucide-react'
import Link from 'next/link'

export default function NewInvoicePage() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const preAgency    = searchParams.get('agency') || ''

  const [agencies, setAgencies] = useState<Agency[]>([])
  const [plans,    setPlans]    = useState<SaasPlan[]>([])
  const [saving,   setSaving]   = useState(false)

  const [form, setForm] = useState({
    agency_id:  preAgency,
    issue_date: new Date().toISOString().split('T')[0],
    due_date:   new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    tva_rate:   18,
    notes:      '',
    status:     'draft' as const,
  })

  const [items, setItems] = useState<InvoiceItem[]>([
    { description: '', quantity: 1, unit_price_ht: 0, total_ht: 0 },
  ])

  useEffect(() => {
    Promise.all([
      getDocs(query(collection(db, COLLECTIONS.AGENCIES), orderBy('name'))),
      getDocs(collection(db, COLLECTIONS.PLANS)),
    ]).then(([agSnap, plSnap]) => {
      setAgencies(agSnap.docs.map(d => convertDoc<Agency>(d.id, d.data())))
      const allPlans = plSnap.docs
        .map(d => convertDoc<SaasPlan>(d.id, d.data()))
        .filter(p => p.is_active)
        .sort((a, b) => {
          if (a.is_trial) return -1
          if (b.is_trial) return 1
          return (a.duration_months ?? 0) - (b.duration_months ?? 0)
        })
      setPlans(allPlans)
    })
  }, [])

  // Quand on choisit une formule, pré-remplit la première ligne
  function applyPlan(planId: string) {
    if (!planId) return
    const plan = plans.find(p => p.id === planId)
    if (!plan) return

    const description = plan.is_trial
      ? `Essai gratuit — ${plan.name}`
      : `Abonnement plateforme — ${plan.name}`

    const unit_price_ht = plan.price_ht ?? 0
    const total_ht      = unit_price_ht * 1

    setItems(prev => {
      const updated = [...prev]
      updated[0] = { ...updated[0], description, unit_price_ht, total_ht }
      return updated
    })

    // Synchronise aussi le taux TVA avec la formule
    setForm(f => ({ ...f, tva_rate: plan.tva_rate ?? 18 }))
  }

  function updateItem(idx: number, field: keyof InvoiceItem, value: string | number) {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item
      const updated = { ...item, [field]: value }
      if (field === 'quantity' || field === 'unit_price_ht') {
        updated.total_ht = Math.round(Number(updated.quantity) * Number(updated.unit_price_ht) * 100) / 100
      }
      return updated
    }))
  }

  function addItem() {
    setItems(prev => [...prev, { description: '', quantity: 1, unit_price_ht: 0, total_ht: 0 }])
  }

  function removeItem(idx: number) {
    if (items.length === 1) return
    setItems(prev => prev.filter((_, i) => i !== idx))
  }

  const subtotal_ht = items.reduce((s, i) => s + i.total_ht, 0)
  const tva_amount  = Math.round(subtotal_ht * form.tva_rate / 100 * 100) / 100
  const total_ttc   = Math.round((subtotal_ht + tva_amount) * 100) / 100

  async function generateInvoiceNumber(): Promise<string> {
    const year  = new Date().getFullYear()
    const snap  = await getDocs(collection(db, COLLECTIONS.INVOICES))
    const yearInvoices = snap.docs.filter(d => d.data().invoice_number?.includes(`-${year}-`))
    const num   = (yearInvoices.length + 1).toString().padStart(3, '0')
    return `MAG-${year}-${num}`
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.agency_id) { toast.error('Sélectionnez une agence'); return }
    if (items.some(i => !i.description)) { toast.error('Remplissez toutes les descriptions'); return }
    setSaving(true)
    try {
      const agencyDoc   = await getDoc(doc(db, COLLECTIONS.AGENCIES, form.agency_id))
      const agency_name = agencyDoc.exists() ? agencyDoc.data().name : 'Agence inconnue'
      const invoice_number = await generateInvoiceNumber()

      await addDoc(collection(db, COLLECTIONS.INVOICES), {
        ...form,
        agency_name,
        invoice_number,
        items,
        subtotal_ht,
        tva_amount,
        total_ttc,
        created_at: new Date().toISOString(),
        created_by: auth.currentUser?.uid || '',
      })
      toast.success(`Facture ${invoice_number} créée`)
      router.push('/saas-admin/invoices')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  function fmt(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' FCFA'
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/saas-admin/invoices"
          className="p-2 rounded-lg"
          style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Nouvelle facture</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Numéro auto-généré à la création</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Destinataire & dates */}
        <section className="rounded-xl p-5 space-y-4"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <h2 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Destinataire & dates</h2>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-3">
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Agence *
              </label>
              <select
                value={form.agency_id}
                onChange={e => setForm(f => ({ ...f, agency_id: e.target.value }))}
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="">Sélectionner une agence…</option>
                {agencies.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Date d'émission *
              </label>
              <input
                type="date"
                value={form.issue_date}
                onChange={e => setForm(f => ({ ...f, issue_date: e.target.value }))}
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Date d'échéance *
              </label>
              <input
                type="date"
                value={form.due_date}
                onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))}
                required
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Statut
              </label>
              <select
                value={form.status}
                onChange={e => setForm(f => ({ ...f, status: e.target.value as any }))}
                className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="draft">Brouillon</option>
                <option value="sent">Envoyée</option>
                <option value="paid">Payée</option>
              </select>
            </div>
          </div>
        </section>

        {/* Lignes */}
        <section className="rounded-xl p-5 space-y-4"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <h2 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Lignes de facturation</h2>

          {/* Sélecteur de formule */}
          {plans.length > 0 && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <Zap className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <label className="text-xs font-medium shrink-0" style={{ color: 'var(--text-secondary)' }}>
                Pré-remplir avec une formule
              </label>
              <select
                defaultValue=""
                onChange={e => { applyPlan(e.target.value); e.target.value = '' }}
                className="flex-1 px-3 py-1.5 rounded-lg text-sm outline-none"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="">Choisir une formule…</option>
                {plans.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.is_trial ? ' — Gratuit' : ` — ${p.price_ht?.toLocaleString('fr-FR')} FCFA HT`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Entêtes */}
          <div className="grid grid-cols-12 gap-3 text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--text-muted)' }}>
            <div className="col-span-5">Description</div>
            <div className="col-span-2 text-center">Qté</div>
            <div className="col-span-2 text-right">P.U. HT (FCFA)</div>
            <div className="col-span-2 text-right">Total HT (FCFA)</div>
            <div className="col-span-1" />
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-3 items-center">
              <div className="col-span-5">
                <input
                  value={item.description}
                  onChange={e => updateItem(idx, 'description', e.target.value)}
                  placeholder="Description…"
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="col-span-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={item.quantity}
                  onChange={e => updateItem(idx, 'quantity', parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-lg text-sm text-center outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="col-span-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={item.unit_price_ht}
                  onChange={e => updateItem(idx, 'unit_price_ht', parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-lg text-sm text-right outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="col-span-2 text-sm font-medium text-right" style={{ color: 'var(--text-primary)' }}>
                {fmt(item.total_ht)}
              </div>
              <div className="col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  disabled={items.length === 1}
                  className="p-1.5 rounded-lg text-red-400 disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ background: '#fee2e2' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={addItem}
            className="flex items-center gap-2 text-sm mt-2 px-3 py-2 rounded-lg border border-dashed"
            style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter une ligne
          </button>

          {/* Totaux */}
          <div className="border-t pt-4 mt-2 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex justify-between text-sm">
              <span style={{ color: 'var(--text-muted)' }}>Sous-total HT</span>
              <span style={{ color: 'var(--text-primary)' }}>{fmt(subtotal_ht)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span style={{ color: 'var(--text-muted)' }}>TVA</span>
                <input
                  type="number" min={0} max={100} step={0.1}
                  value={form.tva_rate}
                  onChange={e => setForm(f => ({ ...f, tva_rate: parseFloat(e.target.value) || 0 }))}
                  className="w-14 px-2 py-1 rounded text-xs text-center outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <span style={{ color: 'var(--text-muted)' }}>%</span>
              </div>
              <span style={{ color: 'var(--text-primary)' }}>{fmt(tva_amount)}</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>Total TTC</span>
              <span className="text-xl font-bold" style={{ color: 'var(--accent)' }}>{fmt(total_ttc)}</span>
            </div>
          </div>
        </section>

        {/* Notes */}
        <section className="rounded-xl p-5 space-y-3"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
          <label className="block text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Notes (optionnel)</label>
          <textarea
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            placeholder="Informations complémentaires, conditions de paiement…"
            rows={3}
            className="w-full px-3 py-2.5 rounded-lg text-sm outline-none resize-none"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
          />
        </section>

        {/* Actions */}
        <div className="flex justify-between pt-2">
          <Link href="/saas-admin/invoices"
            className="px-4 py-2.5 rounded-lg text-sm font-medium"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            Annuler
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: 'var(--accent)' }}
          >
            {saving ? 'Création…' : 'Créer la facture'}
          </button>
        </div>
      </form>
    </div>
  )
}
