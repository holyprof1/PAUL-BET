'use client'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { collection, getDocs, query, where, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { SaasPlan } from '@/types'
import { convertDoc } from '@/lib/firebase/collections'
import { CheckCircle, ArrowRight, ArrowLeft, Building2, User, Phone, MapPin, Mail, Sparkles, Clock, Shield, Gift } from 'lucide-react'

// ── Step indicators ────────────────────────────────────────────────────────────
function StepBar({ current }: { current: number }) {
  const steps = ['Choisir une formule', 'Informations', 'Confirmation']
  return (
    <div className="flex items-center justify-center gap-0 mb-10">
      {steps.map((label, i) => (
        <div key={i} className="flex items-center">
          <div className="flex flex-col items-center">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all"
              style={{
                background: i < current ? '#22c55e' : i === current ? 'var(--accent)' : 'var(--bg-elevated)',
                color: i <= current ? '#fff' : 'var(--text-muted)',
                border: `2px solid ${i <= current ? 'transparent' : 'var(--border-subtle)'}`,
              }}
            >
              {i < current ? <CheckCircle className="h-4 w-4" /> : i + 1}
            </div>
            <span
              className="text-xs mt-1.5 font-medium whitespace-nowrap"
              style={{ color: i === current ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              {label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div
              className="w-16 h-0.5 mb-5 mx-1 transition-all"
              style={{ background: i < current ? '#22c55e' : 'var(--border-subtle)' }}
            />
          )}
        </div>
      ))}
    </div>
  )
}

// ── Plan card ─────────────────────────────────────────────────────────────────
function PlanCard({
  plan,
  selected,
  onSelect,
}: {
  plan: SaasPlan
  selected: boolean
  onSelect: () => void
}) {
  const isTrial       = plan.is_trial === true
  const isRecommended = plan.duration_months === 6
  const savings: Record<number, string> = { 3: '', 6: 'Économisez 8%', 12: 'Économisez 15%' }

  // ── Carte essai gratuit ────────────────────────────────
  if (isTrial) {
    return (
      <button
        onClick={onSelect}
        className="relative w-full text-left rounded-2xl p-6 transition-all col-span-full"
        style={{
          background: selected
            ? 'linear-gradient(135deg, rgba(16,185,129,0.25), rgba(5,150,105,0.15))'
            : 'rgba(16,185,129,0.07)',
          border: `2px solid ${selected ? '#10b981' : 'rgba(16,185,129,0.3)'}`,
          boxShadow: selected ? '0 0 0 3px rgba(16,185,129,0.2)' : 'none',
        }}
      >
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.35)' }}>
              <Gift className="h-5 w-5" style={{ color: '#10b981' }} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="font-bold text-lg" style={{ color: 'var(--text-primary)' }}>
                  Essai gratuit — 14 jours
                </span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                  style={{ background: 'rgba(16,185,129,0.2)', color: '#10b981', border: '1px solid rgba(16,185,129,0.35)' }}>
                  GRATUIT
                </span>
              </div>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Accès complet à toutes les fonctionnalités · Aucune carte bancaire · Sans engagement
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-3xl font-black" style={{ color: '#10b981' }}>0 FCFA</span>
            {selected && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
                style={{ background: 'rgba(16,185,129,0.2)' }}>
                <CheckCircle className="h-4 w-4" style={{ color: '#10b981' }} />
                <span className="text-sm font-semibold" style={{ color: '#10b981' }}>Sélectionné</span>
              </div>
            )}
          </div>
        </div>
      </button>
    )
  }

  // ── Carte formule payante ──────────────────────────────
  return (
    <button
      onClick={onSelect}
      className="relative w-full text-left rounded-2xl p-6 transition-all"
      style={{
        background: selected ? 'var(--accent)' : 'var(--bg-elevated)',
        border: `2px solid ${selected ? 'var(--accent)' : isRecommended ? 'var(--accent)' : 'var(--border-subtle)'}`,
        boxShadow: selected ? '0 0 0 4px var(--accent-glow)' : 'none',
        transform: selected ? 'scale(1.02)' : 'scale(1)',
      }}
    >
      {isRecommended && !selected && (
        <div
          className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-xs font-bold text-white"
          style={{ background: 'var(--accent)' }}
        >
          Recommandé
        </div>
      )}
      {savings[plan.duration_months] && (
        <div
          className="absolute top-3 right-3 px-2 py-0.5 rounded-full text-xs font-bold"
          style={{
            background: selected ? 'rgba(255,255,255,0.2)' : '#22c55e20',
            color: selected ? '#fff' : '#22c55e',
          }}
        >
          {savings[plan.duration_months]}
        </div>
      )}

      <div className="flex items-center gap-2 mb-3">
        <Clock className="h-4 w-4" style={{ color: selected ? '#fff' : 'var(--accent)' }} />
        <span className="font-bold text-lg" style={{ color: selected ? '#fff' : 'var(--text-primary)' }}>
          {plan.name}
        </span>
      </div>

      <div className="mb-3">
        <span className="text-4xl font-black" style={{ color: selected ? '#fff' : 'var(--text-primary)' }}>
          {plan.price_ttc.toLocaleString('fr-FR', { minimumFractionDigits: 0 })} FCFA
        </span>
      </div>

      <p className="text-sm" style={{ color: selected ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)' }}>
        {Math.round(plan.price_ttc / plan.duration_months).toLocaleString('fr-FR')} FCFA / mois · Accès complet
      </p>

      {selected && (
        <div className="mt-4 flex items-center gap-2">
          <CheckCircle className="h-4 w-4 text-white" />
          <span className="text-sm font-semibold text-white">Formule sélectionnée</span>
        </div>
      )}
    </button>
  )
}

// ── Input helper ──────────────────────────────────────────────────────────────
function Field({
  label,
  icon: Icon,
  required,
  ...props
}: {
  label: string
  icon: React.ElementType
  required?: boolean
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
        {label} {required && <span style={{ color: 'var(--accent)' }}>*</span>}
      </label>
      <div className="relative">
        <Icon
          className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4"
          style={{ color: 'var(--text-muted)' }}
        />
        <input
          {...props}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm outline-none transition-all"
          style={{
            background: 'var(--bg-base)',
            border: '1.5px solid var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
          onFocus={e => { e.currentTarget.style.borderColor = 'var(--accent)' }}
          onBlur={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)' }}
        />
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
function SignupContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const preselectedPlanId = searchParams.get('plan') ?? ''

  const [step, setStep] = useState(0)
  const [plans, setPlans] = useState<SaasPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [selectedPlanId, setSelectedPlanId] = useState(preselectedPlanId)
  const [submitting, setSubmitting] = useState(false)

  const [form, setForm] = useState({
    agency_name: '',
    email: '',
    phone: '',
    address: '',
    ceo_name: '',
    ceo_email: '',
    message: '',
  })

  // Load plans from Firestore
  useEffect(() => {
    async function loadPlans() {
      try {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.PLANS), where('is_active', '==', true))
        )
        const loaded = snap.docs
          .map(d => convertDoc<SaasPlan>(d.id, d.data()))
          .sort((a, b) => {
            if (a.is_trial) return -1
            if (b.is_trial) return 1
            return a.duration_months - b.duration_months
          })
        setPlans(loaded)
        // Auto-select if plan param provided and found
        if (preselectedPlanId && loaded.find(p => p.id === preselectedPlanId)) {
          setSelectedPlanId(preselectedPlanId)
        } else if (loaded.length > 0 && !selectedPlanId) {
          // Default to trial if available, otherwise recommended (6 months)
          const trial = loaded.find(p => p.is_trial)
          const recommended = loaded.find(p => p.duration_months === 6) ?? loaded[0]
          setSelectedPlanId((trial ?? recommended).id)
        }
      } finally {
        setPlansLoading(false)
      }
    }
    loadPlans()
  }, []) // eslint-disable-line

  function slugify(str: string) {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }

  async function handleSubmit() {
    const plan = plans.find(p => p.id === selectedPlanId)
    if (!plan) return
    setSubmitting(true)
    try {
      await addDoc(collection(db, COLLECTIONS.AGENCY_REQUESTS), {
        agency_name: form.agency_name.trim(),
        slug: slugify(form.agency_name),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        ceo_name: form.ceo_name.trim(),
        ceo_email: form.ceo_email.trim(),
        plan_id: plan.id,
        plan_name: plan.name,
        message: form.message.trim() || null,
        status: 'pending',
        created_at: new Date().toISOString(),
      })
      router.push('/signup/confirmation')
    } catch (err) {
      console.error(err)
      alert('Erreur lors de l\'envoi. Veuillez réessayer.')
      setSubmitting(false)
    }
  }

  const selectedPlan = plans.find(p => p.id === selectedPlanId)

  const step1Valid = !!selectedPlanId
  const step2Valid =
    form.agency_name.trim().length >= 2 &&
    form.email.trim().includes('@') &&
    form.ceo_name.trim().length >= 2 &&
    form.ceo_email.trim().includes('@')

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-base)', color: 'var(--text-primary)' }}
    >
      {/* Nav */}
      <nav
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
      >
        <a href="/" className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white font-bold text-sm"
            style={{ background: 'var(--accent)' }}
          >
            M
          </div>
          <span className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            Magnet Technology
          </span>
        </a>
        <a
          href="/auth/login"
          className="text-sm font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          Déjà client ? Se connecter
        </a>
      </nav>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-start px-4 py-12">
        <div className="w-full max-w-3xl">
          {/* Header */}
          <div className="text-center mb-8">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-4"
              style={{ background: 'var(--accent)20', color: 'var(--accent)', border: '1px solid var(--accent)40' }}
            >
              <Sparkles className="h-3 w-3" />
              Créer votre agence
            </div>
            <h1 className="text-3xl font-black mb-2" style={{ color: 'var(--text-primary)' }}>
              Commencez en quelques minutes
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Soumettez votre demande — notre équipe activera votre espace sous 24h.
            </p>
          </div>

          {/* Step bar */}
          <StepBar current={step} />

          {/* ── STEP 0: Plan selection ── */}
          {step === 0 && (
            <div>
              <h2 className="text-xl font-bold text-center mb-6" style={{ color: 'var(--text-primary)' }}>
                Choisissez votre formule
              </h2>

              {plansLoading ? (
                <div className="flex items-center justify-center py-16">
                  <div
                    className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
                    style={{ borderColor: 'var(--accent)' }}
                  />
                </div>
              ) : plans.length === 0 ? (
                <div className="text-center py-12">
                  <p style={{ color: 'var(--text-muted)' }}>Aucune formule disponible pour le moment.</p>
                  <p className="text-sm mt-2" style={{ color: 'var(--text-muted)' }}>
                    Contactez-nous à{' '}
                    <a href="mailto:contact@magnet-techci.com" style={{ color: 'var(--accent)' }}>
                      contact@magnet-techci.com
                    </a>
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 items-start">
                  {plans.map(plan => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      selected={selectedPlanId === plan.id}
                      onSelect={() => setSelectedPlanId(plan.id)}
                    />
                  ))}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  onClick={() => setStep(1)}
                  disabled={!step1Valid}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white transition-all"
                  style={{
                    background: step1Valid ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: step1Valid ? '#fff' : 'var(--text-muted)',
                    boxShadow: step1Valid ? '0 4px 16px var(--accent-glow)' : 'none',
                    cursor: step1Valid ? 'pointer' : 'not-allowed',
                  }}
                >
                  Continuer <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 1: Agency + CEO details ── */}
          {step === 1 && (
            <div>
              <h2 className="text-xl font-bold text-center mb-2" style={{ color: 'var(--text-primary)' }}>
                Informations de votre agence
              </h2>
              {selectedPlan && (
                <p className="text-center text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
                  Formule choisie :{' '}
                  <span style={{ color: selectedPlan.is_trial ? '#10b981' : 'var(--accent)', fontWeight: 600 }}>
                    {selectedPlan.is_trial
                      ? 'Essai gratuit — 14 jours (0 FCFA)'
                      : `${selectedPlan.name} — ${selectedPlan.price_ttc.toLocaleString('fr-FR')} FCFA`
                    }
                  </span>
                </p>
              )}

              <div
                className="rounded-2xl p-6 mb-4 space-y-4"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              >
                <h3
                  className="text-sm font-semibold uppercase tracking-wider flex items-center gap-2 mb-4"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Building2 className="h-4 w-4" /> Agence
                </h3>

                <Field
                  label="Nom de l'agence"
                  icon={Building2}
                  required
                  placeholder="Mon Agence Creative"
                  value={form.agency_name}
                  onChange={e => setForm({ ...form, agency_name: e.target.value })}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field
                    label="Email de contact"
                    icon={Mail}
                    required
                    type="email"
                    placeholder="contact@monagence.fr"
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                  />
                  <Field
                    label="Téléphone"
                    icon={Phone}
                    placeholder="+33 6 00 00 00 00"
                    value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <Field
                  label="Adresse"
                  icon={MapPin}
                  placeholder="123 rue de la Paix, 75001 Paris"
                  value={form.address}
                  onChange={e => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div
                className="rounded-2xl p-6 mb-6 space-y-4"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              >
                <h3
                  className="text-sm font-semibold uppercase tracking-wider flex items-center gap-2 mb-4"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <User className="h-4 w-4" /> CEO / Responsable
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field
                    label="Nom complet"
                    icon={User}
                    required
                    placeholder="Jean Dupont"
                    value={form.ceo_name}
                    onChange={e => setForm({ ...form, ceo_name: e.target.value })}
                  />
                  <Field
                    label="Email du CEO"
                    icon={Mail}
                    required
                    type="email"
                    placeholder="ceo@monagence.fr"
                    value={form.ceo_email}
                    onChange={e => setForm({ ...form, ceo_email: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Message (optionnel)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Dites-nous quelques mots sur votre agence…"
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all resize-none"
                    style={{
                      background: 'var(--bg-base)',
                      border: '1.5px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                    onFocus={e => { e.currentTarget.style.borderColor = 'var(--accent)' }}
                    onBlur={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <button
                  onClick={() => setStep(0)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium"
                  style={{ color: 'var(--text-muted)', background: 'var(--bg-elevated)' }}
                >
                  <ArrowLeft className="h-4 w-4" /> Retour
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!step2Valid || submitting}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white transition-all"
                  style={{
                    background: step2Valid && !submitting ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: step2Valid && !submitting ? '#fff' : 'var(--text-muted)',
                    boxShadow: step2Valid && !submitting ? '0 4px 16px var(--accent-glow)' : 'none',
                    cursor: step2Valid && !submitting ? 'pointer' : 'not-allowed',
                  }}
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      Envoi en cours…
                    </>
                  ) : (
                    <>
                      <Shield className="h-4 w-4" /> Soumettre ma demande
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupContent />
    </Suspense>
  )
}
