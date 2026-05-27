'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { SaasPlan } from '@/types'
import { convertDoc } from '@/lib/firebase/collections'
import { motion } from 'framer-motion'
import {
  CheckCircle2, BarChart2, Users, Calendar, MessageSquare,
  FileText, Zap, Shield, ChevronRight, Star, ArrowRight, Gift,
} from 'lucide-react'

// ── Helpers ────────────────────────────────────────────────────────────────
function fmt(n: number) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' FCFA'
}

const FEATURES = [
  { icon: BarChart2,    title: 'Dashboard en temps réel',    desc: 'Suivez les KPIs de toutes vos agences depuis un tableau de bord centralisé.' },
  { icon: Calendar,     title: 'Calendrier éditorial',       desc: 'Planifiez et organisez tous les contenus : posts, stories, reels par client.' },
  { icon: Users,        title: 'Gestion d\'équipe',          desc: 'Assignez des rôles (CEO, Manager, Employé) et gérez les droits d\'accès.' },
  { icon: CheckCircle2, title: 'Kanban de tâches',           desc: 'Suivez l\'avancement des projets avec un board drag & drop intuitif.' },
  { icon: MessageSquare,title: 'Chat interne',               desc: 'Communiquez en direct avec vos collaborateurs sans quitter la plateforme.' },
  { icon: FileText,     title: 'Facturation PDF',            desc: 'Générez des factures professionnelles en un clic et suivez les paiements.' },
  { icon: Zap,          title: 'Notifications intelligentes',desc: 'Rappels automatiques J-1 et Jour J pour ne jamais manquer une deadline.' },
  { icon: Shield,       title: 'Multi-tenant sécurisé',      desc: 'Chaque agence dispose de son espace isolé et de ses données privées.' },
]

const STATS = [
  { value: '100%', label: 'Cloud & sécurisé' },
  { value: '∞',    label: 'Clients par agence' },
  { value: '24/7', label: 'Disponibilité' },
  { value: '1',    label: 'Plateforme unique' },
]

// ── Avantages communs à toutes les formules ────────────────────────────────
const COMMON_FEATURES = [
  'Calendrier éditorial illimité',
  'Calendrier de production',
  'Gestion des tâches & Kanban',
  'Chat équipe intégré',
  'Notifications & rappels automatiques',
  'Rapports & statistiques',
  'Facturation PDF',
  'Support inclus',
]

// ── Browser frame wrapper ──────────────────────────────────────────────────
function BrowserFrame({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.09)', background: '#10112a', userSelect: 'none' }}>
      <div style={{ background: '#10112a', padding: '9px 16px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', gap: 5 }}>
          {['#ff5f57','#febc2e','#28c840'].map(c => <div key={c} style={{ width: 10, height: 10, borderRadius: '50%', background: c }} />)}
        </div>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ display: 'inline-block', background: 'rgba(255,255,255,0.05)', borderRadius: 20, padding: '3px 16px', fontSize: 10, color: 'rgba(255,255,255,0.3)' }}>
            {url}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          {[0,1].map(i => <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: 'rgba(255,255,255,0.08)' }} />)}
        </div>
      </div>
      {children}
    </div>
  )
}

// ── Dashboard mockup ──────────────────────────────────────────────────────
function DashboardMockup() {
  return (
    <BrowserFrame url="smt.magnet-techci.com/dashboard">
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1440/900', overflow: 'hidden' }}>
        <Image src="/screenshots/dashboard.png" alt="Dashboard Magnet Technology" fill style={{ objectFit: 'cover', objectPosition: 'top left' }} priority unoptimized />
      </div>
    </BrowserFrame>
  )
}

// ── Screenshot-based feature mockups ──────────────────────────────────────
function CalendarScreenshot() {
  return (
    <BrowserFrame url="smt.magnet-techci.com/calendar">
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1440/900', overflow: 'hidden' }}>
        <Image src="/screenshots/calendar.png" alt="Calendrier éditorial" fill style={{ objectFit: 'cover', objectPosition: 'top left' }} unoptimized />
      </div>
    </BrowserFrame>
  )
}

function TasksScreenshot() {
  return (
    <BrowserFrame url="smt.magnet-techci.com/tasks">
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1440/900', overflow: 'hidden' }}>
        <Image src="/screenshots/tasks.png" alt="Gestion des tâches" fill style={{ objectFit: 'cover', objectPosition: 'top left' }} unoptimized />
      </div>
    </BrowserFrame>
  )
}

function ClientsScreenshot() {
  return (
    <BrowserFrame url="smt.magnet-techci.com/clients">
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1440/900', overflow: 'hidden' }}>
        <Image src="/screenshots/clients.png" alt="Gestion des clients" fill style={{ objectFit: 'cover', objectPosition: 'top left' }} unoptimized />
      </div>
    </BrowserFrame>
  )
}

// ── Plan card ──────────────────────────────────────────────────────────────
function PlanCard({ plan, index, recommended }: { plan: SaasPlan; index: number; recommended?: boolean }) {
  const savings: Record<number, string | null> = { 3: null, 6: '-8%', 12: '-20%' }
  const saving = savings[plan.duration_months] ?? null

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
      className="relative rounded-3xl p-8 flex flex-col"
      style={{
        background: recommended
          ? 'linear-gradient(135deg, #4f6ef7, #7c3aed)'
          : 'rgba(255,255,255,0.05)',
        border: recommended ? 'none' : '1px solid rgba(255,255,255,0.1)',
        boxShadow: recommended ? '0 20px 60px rgba(79,110,247,0.4)' : '0 4px 20px rgba(0,0,0,0.2)',
      }}
    >
      {recommended && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <span className="bg-yellow-400 text-yellow-900 text-xs font-bold px-4 py-1.5 rounded-full flex items-center gap-1">
            <Star className="h-3 w-3 fill-current" /> Le plus populaire
          </span>
        </div>
      )}

      {saving && (
        <span className="self-start mb-3 text-xs font-bold px-3 py-1 rounded-full"
          style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
          {saving} économisé
        </span>
      )}

      <h3 className="text-2xl font-bold text-white mb-1">{plan.name}</h3>
      <p className="text-sm mb-5" style={{ color: 'rgba(255,255,255,0.6)' }}>
        Accès complet à toutes les fonctionnalités
      </p>

      {/* Prix TTC uniquement */}
      <div className="mb-6">
        <span className="text-5xl font-extrabold text-white">{fmt(plan.price_ttc)}</span>
        <p className="text-sm mt-1.5" style={{ color: 'rgba(255,255,255,0.55)' }}>
          soit {fmt(Math.round(plan.price_ttc / plan.duration_months))} / mois
        </p>
      </div>

      <Link href={`/signup?plan=${plan.id}`}
        className="text-center py-3.5 rounded-2xl text-sm font-bold transition-all hover:scale-105 mb-6"
        style={{
          background: recommended ? '#fff' : 'rgba(255,255,255,0.12)',
          color: recommended ? '#4f6ef7' : '#fff',
          border: recommended ? 'none' : '1px solid rgba(255,255,255,0.2)',
        }}
      >
        Choisir cette formule →
      </Link>
    </motion.div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function LandingPage() {
  const [plans, setPlans] = useState<SaasPlan[]>([])

  useEffect(() => {
    getDocs(query(collection(db, COLLECTIONS.PLANS), where('is_active', '==', true)))
      .then(snap => {
        const list = snap.docs
          .map(d => convertDoc<SaasPlan>(d.id, d.data()))
          .sort((a, b) => {
            if (a.is_trial) return -1
            if (b.is_trial) return 1
            return a.duration_months - b.duration_months
          })
        setPlans(list)
      })
  }, [])

  return (
    <div className="min-h-screen" style={{ background: '#0a0a1a', color: '#fff' }}>

      {/* ── Nav ── */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4"
        style={{ background: 'rgba(10,10,26,0.8)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)' }}>
            <span className="text-white font-black text-sm">M</span>
          </div>
          <span className="font-bold text-white text-lg">Magnet Technology</span>
        </div>
        <div className="flex items-center gap-4">
          <a href="#features" className="text-sm hidden md:block"
            style={{ color: 'rgba(255,255,255,0.6)' }}
            onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}>
            Fonctionnalités
          </a>
          <a href="#pricing" className="text-sm hidden md:block"
            style={{ color: 'rgba(255,255,255,0.6)' }}
            onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}>
            Tarifs
          </a>
          <Link href="/auth/login"
            className="text-sm font-medium px-4 py-2 rounded-xl transition-all"
            style={{ color: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.15)' }}>
            Connexion
          </Link>
          <Link href="/signup"
            className="text-sm font-bold px-5 py-2 rounded-xl transition-all hover:scale-105"
            style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)', color: '#fff', boxShadow: '0 4px 20px rgba(79,110,247,0.4)' }}>
            Créer une agence
          </Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="relative pt-32 pb-24 px-6 text-center overflow-hidden">
        {/* Gradient orbs */}
        <div className="absolute top-20 left-1/4 w-96 h-96 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(79,110,247,0.15) 0%, transparent 70%)', filter: 'blur(40px)' }} />
        <div className="absolute top-40 right-1/4 w-80 h-80 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.12) 0%, transparent 70%)', filter: 'blur(40px)' }} />

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <span className="inline-flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-full mb-6"
            style={{ background: 'rgba(79,110,247,0.15)', border: '1px solid rgba(79,110,247,0.3)', color: '#a5b4fc' }}>
            <Zap className="h-3 w-3" /> Plateforme SaaS pour agences de communication
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.7 }}
          className="text-5xl md:text-7xl font-black leading-tight mb-6 max-w-5xl mx-auto"
        >
          La plateforme tout-en-un pour les{' '}
          <span style={{ background: 'linear-gradient(135deg,#4f6ef7,#a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            agences de communication
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }}
          className="text-xl max-w-2xl mx-auto mb-10"
          style={{ color: 'rgba(255,255,255,0.55)' }}
        >
          Gérez vos clients, votre équipe, vos contenus et vos tâches depuis un seul espace.
          Conçu par <strong style={{ color: 'rgba(255,255,255,0.8)' }}>Magnet Technology</strong> pour les agences ambitieuses.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.5 }}
          className="flex items-center justify-center gap-4 flex-wrap"
        >
          <Link href="/signup"
            className="flex items-center gap-2 px-8 py-4 rounded-2xl text-base font-bold transition-all hover:scale-105 hover:shadow-2xl"
            style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)', color: '#fff', boxShadow: '0 8px 30px rgba(79,110,247,0.5)' }}>
            Démarrer maintenant <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="#pricing"
            className="flex items-center gap-2 px-8 py-4 rounded-2xl text-base font-medium transition-all"
            style={{ border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)' }}>
            Voir les tarifs
          </a>
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}
          className="flex items-center justify-center gap-12 mt-16 flex-wrap"
        >
          {STATS.map(s => (
            <div key={s.label} className="text-center">
              <p className="text-3xl font-black" style={{ color: '#a5b4fc' }}>{s.value}</p>
              <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>{s.label}</p>
            </div>
          ))}
        </motion.div>

        {/* Dashboard preview */}
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 1, ease: 'easeOut' }}
          className="relative mt-20 max-w-5xl mx-auto"
        >
          {/* Glow */}
          <div className="absolute -inset-x-10 -bottom-10 pointer-events-none"
            style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(79,110,247,0.28) 0%, transparent 65%)', filter: 'blur(30px)', height: '160px', bottom: '-60px' }} />
          <div style={{ transform: 'perspective(1400px) rotateX(4deg)', transformOrigin: 'bottom center', filter: 'drop-shadow(0 40px 80px rgba(79,110,247,0.25))' }}>
            <DashboardMockup />
          </div>
        </motion.div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="py-24 px-6 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="text-center mb-16">
          <p className="text-sm font-semibold mb-3" style={{ color: '#a5b4fc' }}>FONCTIONNALITÉS</p>
          <h2 className="text-4xl font-black mb-4">Tout ce dont votre agence a besoin</h2>
          <p className="text-lg max-w-xl mx-auto" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Une suite complète d'outils pensée pour les agences de communication modernes.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ delay: i * 0.05, duration: 0.4 }}
              className="rounded-2xl p-6"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                style={{ background: 'linear-gradient(135deg,rgba(79,110,247,0.2),rgba(124,58,237,0.2))' }}>
                <f.icon className="h-5 w-5" style={{ color: '#a5b4fc' }} />
              </div>
              <h3 className="font-bold text-sm mb-2 text-white">{f.title}</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Product screenshots ── */}
      <section className="py-20 px-6 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="text-center mb-12">
          <p className="text-sm font-semibold mb-3" style={{ color: '#a5b4fc' }}>APERÇU DE LA PLATEFORME</p>
          <h2 className="text-4xl font-black mb-4">Tout dans un seul espace de travail</h2>
          <p className="text-lg max-w-xl mx-auto" style={{ color: 'rgba(255,255,255,0.5)' }}>
            De la planification éditoriale au suivi des tâches, en passant par la communication d&apos;équipe.
          </p>
        </motion.div>

        {/* Bento grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Calendrier */}
          <motion.div
            initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: 0, duration: 0.5 }}
            className="flex flex-col gap-4"
          >
            <CalendarScreenshot />
            <div>
              <p className="font-bold text-white text-sm mb-1">Calendrier éditorial</p>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
                Planifiez chaque publication par client, réseau social et semaine. Visualisez, déplacez, validez en un clic.
              </p>
            </div>
          </motion.div>

          {/* Tâches */}
          <motion.div
            initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="flex flex-col gap-4"
          >
            <TasksScreenshot />
            <div>
              <p className="font-bold text-white text-sm mb-1">Kanban de tâches</p>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
                Suivez l&apos;avancement de chaque tâche en temps réel. Assignez, priorisez et visualisez les blocages.
              </p>
            </div>
          </motion.div>

          {/* Clients */}
          <motion.div
            initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="flex flex-col gap-4"
          >
            <ClientsScreenshot />
            <div>
              <p className="font-bold text-white text-sm mb-1">Gestion des clients</p>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
                Tous vos clients en un coup d&apos;œil. Accédez au calendrier éditorial et de production de chacun.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="py-24 px-6" style={{ background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            className="text-center mb-16">
            <p className="text-sm font-semibold mb-3" style={{ color: '#a5b4fc' }}>COMMENT ÇA MARCHE</p>
            <h2 className="text-4xl font-black">Opérationnel en 3 étapes</h2>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { n: '01', t: 'Choisissez votre formule', d: 'Démarrez avec 14 jours gratuits ou choisissez directement une formule 3, 6 ou 12 mois.' },
              { n: '02', t: 'Soumettez votre demande', d: 'Remplissez les informations de votre agence et de votre compte administrateur.' },
              { n: '03', t: 'Accédez à la plateforme', d: 'Notre équipe active votre compte sous 24h. Connectez-vous et commencez à travailler.' },
            ].map((s, i) => (
              <motion.div key={s.n}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }} transition={{ delay: i * 0.1 }}
                className="text-center"
              >
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-5"
                  style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)', boxShadow: '0 8px 24px rgba(79,110,247,0.3)' }}>
                  <span className="text-xl font-black text-white">{s.n}</span>
                </div>
                <h3 className="font-bold text-lg mb-2 text-white">{s.t}</h3>
                <p className="text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>{s.d}</p>
                {i < 2 && <ChevronRight className="hidden md:block h-6 w-6 absolute mt-5" style={{ color: '#4f6ef7' }} />}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section id="pricing" className="py-24 px-6 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="text-center mb-16">
          <p className="text-sm font-semibold mb-3" style={{ color: '#a5b4fc' }}>TARIFS</p>
          <h2 className="text-4xl font-black mb-4">Formules transparentes</h2>
          <p className="text-lg max-w-xl mx-auto" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Sans engagement caché. Choisissez la durée qui vous convient.
          </p>
        </motion.div>

        {plans.length === 0 ? (
          <div className="space-y-6">
            {/* Skeleton essai */}
            <div className="h-24 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.05)' }} />
            <div className="flex justify-center gap-5">
              {[1,2,3].map(i => (
                <div key={i} className="w-80 h-80 rounded-3xl animate-pulse"
                  style={{ background: 'rgba(255,255,255,0.05)' }} />
              ))}
            </div>
          </div>
        ) : (() => {
          const trialPlan  = plans.find(p => p.is_trial)
          const paidPlans  = plans.filter(p => !p.is_trial)
          return (
            <div className="space-y-8 max-w-5xl mx-auto">
              {/* ── Bannière essai gratuit ── */}
              {trialPlan && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="relative rounded-2xl overflow-hidden"
                  style={{
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.15), rgba(5,150,105,0.08))',
                    border: '1px solid rgba(16,185,129,0.35)',
                  }}
                >
                  <div className="px-8 py-6 flex flex-col md:flex-row items-center justify-between gap-5">
                    <div className="flex items-center gap-5">
                      <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                        style={{ background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.3)' }}>
                        <Gift className="h-6 w-6" style={{ color: '#10b981' }} />
                      </div>
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <span className="text-xl font-black text-white">Essai gratuit — 14 jours</span>
                          <span className="text-xs font-bold px-3 py-1 rounded-full"
                            style={{ background: 'rgba(16,185,129,0.25)', color: '#10b981', border: '1px solid rgba(16,185,129,0.4)' }}>
                            GRATUIT
                          </span>
                        </div>
                        <p className="text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
                          Accès complet à toutes les fonctionnalités · Aucune carte bancaire requise · Sans engagement
                        </p>
                      </div>
                    </div>
                    <Link href={`/signup?plan=${trialPlan.id}`}
                      className="shrink-0 px-7 py-3 rounded-2xl text-sm font-bold transition-all hover:scale-105 whitespace-nowrap"
                      style={{ background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', boxShadow: '0 4px 20px rgba(16,185,129,0.4)' }}>
                      Démarrer l&apos;essai →
                    </Link>
                  </div>
                </motion.div>
              )}

              {/* ── Formules payantes ── */}
              {paidPlans.length > 0 && (
                <div>
                  <p className="text-center text-sm mb-6" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    — ou choisissez directement une formule payante —
                  </p>
                  <div className={`grid gap-6 ${paidPlans.length === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
                    {paidPlans.map((plan, i) => (
                      <PlanCard key={plan.id} plan={plan} index={i} recommended={plan.duration_months === 6} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })()}

        {/* Avantages communs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ delay: 0.2 }}
          className="mt-12 rounded-2xl p-8"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          <p className="text-center text-sm font-semibold mb-6" style={{ color: '#a5b4fc' }}>
            TOUT EST INCLUS — QUELLE QUE SOIT LA FORMULE
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {COMMON_FEATURES.map((f, i) => (
              <div key={i} className="flex items-center gap-2 text-sm" style={{ color: 'rgba(255,255,255,0.75)' }}>
                <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: '#6ee7b7' }} />
                {f}
              </div>
            ))}
          </div>
        </motion.div>

        <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
          className="text-center text-sm mt-6" style={{ color: 'rgba(255,255,255,0.3)' }}>
          Prix TTC. Facturation à l'activation du compte.
        </motion.p>
      </section>

      {/* ── CTA final ── */}
      <section className="py-24 px-6 text-center" style={{ background: 'linear-gradient(135deg, rgba(79,110,247,0.1), rgba(124,58,237,0.1))' }}>
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          <h2 className="text-4xl font-black mb-4">Prêt à booster votre agence ?</h2>
          <p className="text-lg mb-8 max-w-xl mx-auto" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Rejoignez les agences qui font confiance à Magnet Technology.
          </p>
          <Link href="/signup"
            className="inline-flex items-center gap-2 px-10 py-4 rounded-2xl text-base font-bold transition-all hover:scale-105"
            style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)', color: '#fff', boxShadow: '0 8px 30px rgba(79,110,247,0.5)' }}>
            Créer mon agence <ArrowRight className="h-4 w-4" />
          </Link>
        </motion.div>
      </section>

      {/* ── Footer ── */}
      <footer className="py-8 px-6 text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center justify-center gap-3 mb-3">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg,#4f6ef7,#7c3aed)' }}>
            <span className="text-white font-black text-xs">M</span>
          </div>
          <span className="font-bold text-white">Magnet Technology</span>
        </div>
        <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
          © {new Date().getFullYear()} Magnet Technology. Communication Agency Task Manager.
        </p>
        <div className="flex items-center justify-center gap-6 mt-3">
          <Link href="/auth/login" className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>Connexion</Link>
          <Link href="/signup" className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>Créer une agence</Link>
          <a href="mailto:contact@magnet-techci.com" className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>Contact</a>
        </div>
      </footer>
    </div>
  )
}
