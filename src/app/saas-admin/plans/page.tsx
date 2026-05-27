'use client'
import { useEffect, useState } from 'react'
import { db } from '@/lib/firebase/client'
import { collection, getDocs, setDoc, doc, updateDoc } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { SaasPlan } from '@/types'
import { toast } from 'sonner'
import { CreditCard, Save, CheckCircle, Gift } from 'lucide-react'

const DEFAULT_FEATURES = [
  'Calendrier éditorial illimité',
  'Calendrier de production',
  'Gestion des tâches',
  'Notifications & rappels',
  'Rapports PDF',
  'Chat équipe',
  'Enregistrement réunion IA',
]

const PLAN_DEFAULTS: Omit<SaasPlan, 'id' | 'updated_at'>[] = [
  {
    name: 'Essai gratuit',
    duration_months: 0,
    price_ht: 0,
    tva_rate: 0,
    price_ttc: 0,
    features: DEFAULT_FEATURES,
    is_active: true,
    is_trial: true,
  },
  {
    name: '3 mois',
    duration_months: 3,
    price_ht: 15254,
    tva_rate: 18,
    price_ttc: 18000,
    features: DEFAULT_FEATURES,
    is_active: true,
  },
  {
    name: '6 mois',
    duration_months: 6,
    price_ht: 42372,
    tva_rate: 18,
    price_ttc: 49999,
    features: DEFAULT_FEATURES,
    is_active: true,
  },
  {
    name: '12 mois',
    duration_months: 12,
    price_ht: 83898,
    tva_rate: 18,
    price_ttc: 99000,
    features: DEFAULT_FEATURES,
    is_active: true,
  },
]

export default function PlansPage() {
  const [plans,   setPlans]   = useState<SaasPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [saving,  setSaving]  = useState<string | null>(null)
  const [edited,  setEdited]  = useState<Record<string, Partial<SaasPlan>>>({})

  useEffect(() => {
    async function load() {
      const snap = await getDocs(collection(db, COLLECTIONS.PLANS))
      if (snap.empty) {
        // Initialiser les formules par défaut
        const now = new Date().toISOString()
        const created: SaasPlan[] = []
        for (let i = 0; i < PLAN_DEFAULTS.length; i++) {
          const id = PLAN_DEFAULTS[i].is_trial ? 'plan_trial' : `plan_${PLAN_DEFAULTS[i].duration_months}m`
          const planData = { ...PLAN_DEFAULTS[i], updated_at: now }
          await setDoc(doc(db, COLLECTIONS.PLANS, id), planData)
          created.push({ id, ...planData })
        }
        setPlans(created)
      } else {
        const loaded = snap.docs
          .map(d => convertDoc<SaasPlan>(d.id, d.data()))
          .sort((a, b) => {
            if (a.is_trial) return -1
            if (b.is_trial) return 1
            return a.duration_months - b.duration_months
          })
        setPlans(loaded)
      }
      setLoading(false)
    }
    load()
  }, [])

  function handleEdit(planId: string, field: keyof SaasPlan, value: string | number | boolean) {
    setEdited(prev => ({
      ...prev,
      [planId]: { ...(prev[planId] || {}), [field]: value },
    }))
    // Recalculer le TTC si HT ou TVA change
    if (field === 'price_ht' || field === 'tva_rate') {
      const plan = plans.find(p => p.id === planId)!
      const ht  = field === 'price_ht'  ? Number(value) : (edited[planId]?.price_ht  ?? plan.price_ht)
      const tva = field === 'tva_rate'  ? Number(value) : (edited[planId]?.tva_rate  ?? plan.tva_rate)
      const ttc = Math.round(ht * (1 + tva / 100) * 100) / 100
      setEdited(prev => ({ ...prev, [planId]: { ...(prev[planId] || {}), [field]: value, price_ttc: ttc } }))
    }
  }

  async function handleSave(planId: string) {
    const changes = edited[planId]
    if (!changes) return
    setSaving(planId)
    try {
      await updateDoc(doc(db, COLLECTIONS.PLANS, planId), {
        ...changes,
        updated_at: new Date().toISOString(),
      })
      setPlans(prev => prev.map(p => p.id === planId ? { ...p, ...changes } : p))
      setEdited(prev => { const n = { ...prev }; delete n[planId]; return n })
      toast.success('Formule mise à jour')
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(null)
    }
  }

  function val<T>(planId: string, field: keyof SaasPlan, fallback: T): T {
    return (edited[planId]?.[field] ?? plans.find(p => p.id === planId)?.[field] ?? fallback) as T
  }

  const ACCENT_COLORS = ['#10b981', '#6366f1', '#8b5cf6', '#ec4899']

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Formules d&apos;abonnement</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
          Configurez les offres proposées aux agences clientes (essai gratuit + 3 formules payantes)
        </p>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Chargement…</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((plan, idx) => {
            const color    = ACCENT_COLORS[idx] || '#6366f1'
            const isDirty  = !!edited[plan.id]
            const isSaving = saving === plan.id
            const isTrial  = plan.is_trial === true

            return (
              <div key={plan.id} className="rounded-xl overflow-hidden flex flex-col"
                style={{ background: 'var(--bg-elevated)', border: `2px solid ${isDirty ? color : isTrial ? color + '50' : 'var(--border-subtle)'}` }}>
                {/* Header couleur */}
                <div className="px-5 py-4" style={{ background: color + '15', borderBottom: `1px solid ${color}30` }}>
                  <div className="flex items-center gap-2">
                    {isTrial
                      ? <Gift className="h-4 w-4" style={{ color }} />
                      : <CreditCard className="h-4 w-4" style={{ color }} />
                    }
                    <span className="font-bold text-sm" style={{ color }}>{plan.name}</span>
                    {isTrial && (
                      <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full"
                        style={{ background: color + '25', color }}>
                        14 jours
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                    {isTrial ? "Période d'essai sans engagement" : `${plan.duration_months} mois d'accès`}
                  </p>
                </div>

                <div className="p-5 flex flex-col flex-1 gap-4">
                  {/* Prix HT — masqué pour l'essai */}
                  {!isTrial && (
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
                        Prix HT (FCFA)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={val<number>(plan.id, 'price_ht', plan.price_ht)}
                        onChange={e => handleEdit(plan.id, 'price_ht', parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-2.5 rounded-lg text-sm font-medium outline-none"
                        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                    </div>
                  )}

                  {/* TVA — masqué pour l'essai */}
                  {!isTrial && (
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-muted)' }}>
                        Taux TVA (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        value={val<number>(plan.id, 'tva_rate', plan.tva_rate)}
                        onChange={e => handleEdit(plan.id, 'tva_rate', parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-2.5 rounded-lg text-sm outline-none"
                        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                    </div>
                  )}

                  {/* Prix TTC (calculé) */}
                  <div className="px-4 py-3 rounded-lg" style={{ background: color + '10' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {isTrial ? 'Coût' : 'Total TTC'}
                    </p>
                    <p className="text-2xl font-bold mt-0.5" style={{ color }}>
                      {isTrial
                        ? 'Gratuit'
                        : `${(val<number>(plan.id, 'price_ttc', plan.price_ttc)).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FCFA`
                      }
                    </p>
                    {isTrial && (
                      <p className="text-xs mt-1" style={{ color }}>Accès complet pendant 14 jours</p>
                    )}
                  </div>

                  {/* Actif */}
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <div
                      onClick={() => handleEdit(plan.id, 'is_active', !val<boolean>(plan.id, 'is_active', plan.is_active))}
                      className="w-9 h-5 rounded-full flex items-center transition-colors relative cursor-pointer"
                      style={{ background: val<boolean>(plan.id, 'is_active', plan.is_active) ? color : 'var(--border-subtle)' }}
                    >
                      <div className="w-3.5 h-3.5 bg-white rounded-full absolute transition-all shadow-sm"
                        style={{ left: val<boolean>(plan.id, 'is_active', plan.is_active) ? '20px' : '2px' }} />
                    </div>
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {isTrial ? 'Essai activé' : 'Formule active'}
                    </span>
                  </label>

                  {/* Features */}
                  <div className="space-y-1.5 flex-1">
                    <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>Inclus</p>
                    {plan.features.map((f, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        <CheckCircle className="h-3 w-3 shrink-0" style={{ color }} />
                        {f}
                      </div>
                    ))}
                  </div>

                  {/* Save */}
                  {isDirty && (
                    <button
                      onClick={() => handleSave(plan.id)}
                      disabled={isSaving}
                      className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-sm font-semibold text-white"
                      style={{ background: color }}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSaving ? 'Sauvegarde…' : 'Enregistrer'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
