'use client'
import { useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { getInitials, STATUS_LABELS } from '@/lib/utils'
import { Task, User, EditorialPost, Client } from '@/types'
import { CheckSquare, Clock, AlertTriangle, TrendingUp, ChevronRight, Users, BookOpen, FileText, Search } from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

// ── Helpers ────────────────────────────────────────────────────────────────
function getCurrentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function getLast6Months() {
  const months = []
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return months
}
function monthLabel(m: string) {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString('fr-FR', { month: 'short' })
}

// ── Stat card ──────────────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, gradient, delay, href }: {
  label: string; value: number; icon: React.ElementType
  gradient: string; delay: number; href?: string
}) {
  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
      whileHover={href ? { scale: 1.03, boxShadow: '0 8px 30px rgba(0,0,0,0.16)' } : undefined}
      whileTap={href ? { scale: 0.98 } : undefined}
      className="rounded-2xl p-5 flex flex-col justify-between"
      style={{ background: gradient, minHeight: 120, boxShadow: '0 4px 20px rgba(0,0,0,0.08)', cursor: href ? 'pointer' : 'default' }}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.85)' }}>{label}</span>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.2)' }}>
          <Icon className="h-4 w-4 text-white" />
        </div>
      </div>
      <div>
        <span className="text-4xl font-bold text-white">{value}</span>
      </div>
    </motion.div>
  )
  return href ? <Link href={href} className="block">{inner}</Link> : inner
}

// ── Bar chart ──────────────────────────────────────────────────────────────
function PerformanceChart({ title, icon: Icon, color, data }: {
  title: string
  icon: React.ElementType
  color: string
  data: { month: string; total: number; posted: number }[]
}) {
  const max = Math.max(...data.map(d => d.total), 1)
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="rounded-2xl p-6"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
    >
      <div className="flex items-center gap-2 mb-6">
        <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: color + '20' }}>
          <Icon className="h-4 w-4" style={{ color }} />
        </div>
        <div>
          <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{title}</h3>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>6 derniers mois</p>
        </div>
        <div className="ml-auto flex items-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: color }} />Postés
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: color + '30' }} />Total
          </span>
        </div>
      </div>

      <div className="flex items-end gap-3 h-40">
        {data.map((d, i) => (
          <div key={d.month} className="flex-1 flex flex-col items-center gap-1">
            <div className="w-full flex items-end justify-center gap-1" style={{ height: 120 }}>
              {/* Total bar (background) */}
              <div className="relative flex-1 rounded-t-lg overflow-hidden flex items-end" style={{ height: '100%', background: 'var(--bg-elevated)' }}>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: d.total > 0 ? `${(d.total / max) * 100}%` : '4px' }}
                  transition={{ delay: i * 0.07 + 0.3, duration: 0.5, ease: 'easeOut' }}
                  className="w-full rounded-t-lg"
                  style={{ background: color + '25', minHeight: 4 }}
                />
                {/* Posted bar (overlay) */}
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: d.posted > 0 ? `${(d.posted / max) * 100}%` : 0 }}
                  transition={{ delay: i * 0.07 + 0.5, duration: 0.5, ease: 'easeOut' }}
                  className="absolute bottom-0 left-0 right-0 rounded-t-lg"
                  style={{ background: color }}
                />
              </div>
            </div>
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>{monthLabel(d.month)}</span>
            <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {d.posted}/{d.total}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  )
}

// ── Progress ring ──────────────────────────────────────────────────────────
function ProgressBar({ done, total, color }: { done: number; total: number; color: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <div className="flex items-center gap-2 mt-2">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ background: color }}
        />
      </div>
      <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--text-secondary)', minWidth: 36 }}>
        {done}/{total}
      </span>
    </div>
  )
}

// ── Status badge ───────────────────────────────────────────────────────────
function StatusDot({ status }: { status: string }) {
  const cfg: Record<string, { color: string; label: string }> = {
    todo:        { color: '#94a3b8', label: 'À faire' },
    in_progress: { color: '#f59e0b', label: 'En cours' },
    done:        { color: '#10b981', label: 'Terminé' },
    overdue:     { color: '#ef4444', label: 'En retard' },
  }
  const c = cfg[status] || cfg.todo
  return (
    <span className="flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full"
      style={{ background: c.color + '18', color: c.color }}>
      <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: c.color }} />
      {c.label}
    </span>
  )
}

// ── Section wrapper ────────────────────────────────────────────────────────
function Section({ title, icon: Icon, action, filter, children }: {
  title: string; icon: React.ElementType; action?: React.ReactNode
  filter?: React.ReactNode; children: React.ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="rounded-2xl overflow-hidden"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
    >
      <div className="px-5 py-4 flex items-center justify-between gap-3" style={{ borderBottom: filter ? undefined : '1px solid var(--border-subtle)' }}>
        <div className="flex items-center gap-2 shrink-0">
          <Icon className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{title}</h3>
        </div>
        {filter && <div className="flex-1">{filter}</div>}
        {action}
      </div>
      {filter && <div style={{ borderBottom: '1px solid var(--border-subtle)' }} />}
      {children}
    </motion.div>
  )
}

// ── Pagination bar ─────────────────────────────────────────────────────────
function Pager({ page, total, onChange }: { page: number; total: number; onChange: (p: number) => void }) {
  if (total <= 1) return null
  const range: number[] = []
  for (let i = Math.max(1, page - 2); i <= Math.min(total, page + 2); i++) range.push(i)
  return (
    <div className="flex items-center justify-center gap-1 px-5 py-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
      <button onClick={() => onChange(page - 1)} disabled={page === 1}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold disabled:opacity-30 transition-colors"
        style={{ color: 'var(--accent)', background: 'var(--accent-light)' }}>‹</button>

      {range[0] > 1 && <>
        <button onClick={() => onChange(1)} className="w-7 h-7 rounded-lg text-xs font-semibold transition-colors"
          style={{ color: 'var(--accent)', background: 'var(--accent-light)' }}>1</button>
        {range[0] > 2 && <span className="text-xs px-0.5" style={{ color: 'var(--text-muted)' }}>…</span>}
      </>}

      {range.map(p => (
        <button key={p} onClick={() => onChange(p)}
          className="w-7 h-7 rounded-lg text-xs font-semibold transition-all"
          style={{
            background: p === page ? 'var(--accent)' : 'var(--accent-light)',
            color: p === page ? '#fff' : 'var(--accent)',
            fontWeight: p === page ? 700 : 500,
          }}>{p}</button>
      ))}

      {range[range.length - 1] < total && <>
        {range[range.length - 1] < total - 1 && <span className="text-xs px-0.5" style={{ color: 'var(--text-muted)' }}>…</span>}
        <button onClick={() => onChange(total)} className="w-7 h-7 rounded-lg text-xs font-semibold transition-colors"
          style={{ color: 'var(--accent)', background: 'var(--accent-light)' }}>{total}</button>
      </>}

      <button onClick={() => onChange(page + 1)} disabled={page === total}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold disabled:opacity-30 transition-colors"
        style={{ color: 'var(--accent)', background: 'var(--accent-light)' }}>›</button>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, agencyId } = useAuthStore()
  const [tasks,         setTasks]         = useState<Task[]>([])
  const [users,         setUsers]         = useState<User[]>([])
  const [clients,       setClients]       = useState<Client[]>([])
  const [posts,         setPosts]         = useState<EditorialPost[]>([])
  const [allPosts,      setAllPosts]      = useState<EditorialPost[]>([])
  const [loading,       setLoading]       = useState(true)
  const [searchClient,  setSearchClient]  = useState('')
  const [filterMember,  setFilterMember]  = useState('all')
  const [clientPage,    setClientPage]    = useState(1)
  const [memberPage,    setMemberPage]    = useState(1)

  const ITEMS_PER_PAGE = 4

  const currentMonth = getCurrentMonth()
  const last6 = getLast6Months()

  useEffect(() => { if (user && agencyId) load() }, [user, agencyId])
  useEffect(() => { setClientPage(1) }, [searchClient])
  useEffect(() => { setMemberPage(1) }, [filterMember])

  async function load() {
    if (!agencyId) return
    const [tasksSnap, usersSnap, clientsSnap, postsSnap, allPostsSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.TASKS),          where('agency_id', '==', agencyId))),
      getDocs(query(collection(db, COLLECTIONS.USERS),          where('agency_id', '==', agencyId))),
      getDocs(query(collection(db, COLLECTIONS.CLIENTS),        where('agency_id', '==', agencyId))),
      getDocs(query(collection(db, COLLECTIONS.EDITORIAL_POSTS), where('agency_id', '==', agencyId), where('month', '==', currentMonth))),
      getDocs(query(collection(db, COLLECTIONS.EDITORIAL_POSTS), where('agency_id', '==', agencyId))),
    ])
    setTasks(tasksSnap.docs.map(d => convertDoc<Task>(d.id, d.data())))
    setUsers(usersSnap.docs.map(d => convertDoc<User>(d.id, d.data())).filter(u => u.is_active !== false))
    setClients(clientsSnap.docs.map(d => convertDoc<Client>(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name)))
    setPosts(postsSnap.docs.map(d => convertDoc<EditorialPost>(d.id, d.data())))
    setAllPosts(allPostsSnap.docs.map(d => convertDoc<EditorialPost>(d.id, d.data())))
    setLoading(false)
  }

  // ── Stats tâches ──
  const totalTasks   = tasks.length
  const doneTasks    = tasks.filter(t => t.status === 'done').length
  const inProgress   = tasks.filter(t => t.status === 'in_progress').length
  const overdueTasks = tasks.filter(t => t.status === 'overdue').length

  // ── Clients : posts/stories du mois ──
  const clientStats = clients.map(c => {
    const cp = posts.filter(p => p.client_id === c.id)
    const totalPosts   = cp.filter(p => (p.type || 'post') === 'post').length
    const postedPosts  = cp.filter(p => (p.type || 'post') === 'post'  && p.post_status === 'poste').length
    const totalStories = cp.filter(p => p.type === 'story').length
    const postedStories = cp.filter(p => p.type === 'story' && p.post_status === 'poste').length
    return { client: c, totalPosts, postedPosts, totalStories, postedStories }
  }).filter(s => s.totalPosts > 0 || s.totalStories > 0)

  // ── Membres : tâches assignées ──
  const allMemberTasks = users.map(u => {
    const myTasks = tasks.filter(t => t.assigned_to === u.id)
    return { user: u, tasks: myTasks.slice(0, 3), total: myTasks.length }
  }).filter(m => m.total > 0)

  const filteredClientStats = searchClient.trim()
    ? clientStats.filter(s => s.client.name.toLowerCase().includes(searchClient.toLowerCase()))
    : clientStats

  const filteredMemberTasks = filterMember === 'all'
    ? allMemberTasks
    : allMemberTasks.filter(m => m.user.id === filterMember)

  // Pagination
  const clientTotalPages = Math.ceil(filteredClientStats.length / ITEMS_PER_PAGE)
  const memberTotalPages = Math.ceil(filteredMemberTasks.length / ITEMS_PER_PAGE)
  const pagedClients = filteredClientStats.slice((clientPage - 1) * ITEMS_PER_PAGE, clientPage * ITEMS_PER_PAGE)
  const pagedMembers = filteredMemberTasks.slice((memberPage - 1) * ITEMS_PER_PAGE, memberPage * ITEMS_PER_PAGE)

  // ── Performance par mois ──
  const postPerf = last6.map(m => {
    const mp = allPosts.filter(p => p.month === m && (p.type || 'post') === 'post')
    return { month: m, total: mp.length, posted: mp.filter(p => p.post_status === 'poste').length }
  })
  const storyPerf = last6.map(m => {
    const mp = allPosts.filter(p => p.month === m && p.type === 'story')
    return { month: m, total: mp.length, posted: mp.filter(p => p.post_status === 'poste').length }
  })

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: 'var(--accent)' }} />
    </div>
  )

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Bonjour, {user?.full_name?.split(' ')[0]} 👋
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </motion.div>

      {/* ── Stats tâches ── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total tâches"  value={totalTasks}   icon={CheckSquare}   gradient="linear-gradient(135deg,#a78bfa,#c4b5fd)" delay={0}    href="/tasks" />
        <StatCard label="En cours"      value={inProgress}   icon={Clock}         gradient="linear-gradient(135deg,#43c6ac,#6edcc4)" delay={0.06} href="/tasks" />
        <StatCard label="Terminées"     value={doneTasks}    icon={TrendingUp}    gradient="linear-gradient(135deg,#4f6ef7,#7c9ff5)" delay={0.12} href="/tasks" />
        <StatCard label="En retard"     value={overdueTasks} icon={AlertTriangle} gradient="linear-gradient(135deg,#f07b6b,#f4a89a)" delay={0.18} href="/tasks" />
      </div>

      {/* ── Performances ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <PerformanceChart title="Performance Posts" icon={FileText} color="#4f6ef7" data={postPerf} />
        <PerformanceChart title="Performance Stories" icon={BookOpen} color="#a78bfa" data={storyPerf} />
      </div>

      {/* ── Clients + Équipe ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">

        {/* Clients du mois */}
        <Section
          title={`Clients — ${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`}
          icon={TrendingUp}
          filter={
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
              <input
                value={searchClient}
                onChange={e => setSearchClient(e.target.value)}
                placeholder="Filtrer un client..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg outline-none"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
              />
            </div>
          }
          action={
            <Link href="/clients" className="text-xs font-medium flex items-center gap-1 shrink-0" style={{ color: 'var(--accent)' }}>
              Voir tout <ChevronRight className="h-3 w-3" />
            </Link>
          }
        >
          {filteredClientStats.length === 0 ? (
            <p className="text-center py-8 text-sm" style={{ color: 'var(--text-muted)' }}>
              {searchClient ? 'Aucun client trouvé' : 'Aucun contenu ce mois-ci'}
            </p>
          ) : (
            <div className="divide-y" style={{ '--tw-divide-opacity': 1 } as React.CSSProperties}>
              {pagedClients.map(({ client, totalPosts, postedPosts, totalStories, postedStories }, i) => (
                <motion.div
                  key={client.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 + 0.2 }}
                  className="px-5 py-3.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ background: client.color || 'var(--accent)' }}>
                      {client.name[0].toUpperCase()}
                    </div>
                    <span className="font-semibold text-sm truncate flex-1" style={{ color: 'var(--text-primary)' }}>
                      {client.name}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                      {postedPosts + postedStories}/{totalPosts + totalStories} publiés
                    </span>
                  </div>
                  {totalPosts > 0 && (
                    <div className="ml-11">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Posts</span>
                      <ProgressBar done={postedPosts} total={totalPosts} color="#4f6ef7" />
                    </div>
                  )}
                  {totalStories > 0 && (
                    <div className="ml-11 mt-1.5">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Stories</span>
                      <ProgressBar done={postedStories} total={totalStories} color="#a78bfa" />
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
          <Pager page={clientPage} total={clientTotalPages} onChange={setClientPage} />
        </Section>

        {/* Équipe & tâches */}
        <Section
          title="Équipe & tâches"
          icon={Users}
          filter={
            <select
              value={filterMember}
              onChange={e => setFilterMember(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg outline-none appearance-none"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
            >
              <option value="all">Tous les membres</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>{u.full_name}</option>
              ))}
            </select>
          }
          action={
            <Link href="/team" className="text-xs font-medium flex items-center gap-1 shrink-0" style={{ color: 'var(--accent)' }}>
              Voir tout <ChevronRight className="h-3 w-3" />
            </Link>
          }
        >
          {filteredMemberTasks.length === 0 ? (
            <p className="text-center py-8 text-sm" style={{ color: 'var(--text-muted)' }}>Aucune tâche assignée</p>
          ) : (
            <div className="divide-y" style={{ '--tw-divide-opacity': 1 } as React.CSSProperties}>
              {pagedMembers.map(({ user: u, tasks: mt, total }, i) => (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 + 0.2 }}
                  className="px-5 py-3.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <Avatar className="h-8 w-8 shrink-0" style={{ borderRadius: 8 } as React.CSSProperties}>
                      <AvatarImage src={u.avatar_url} style={{ borderRadius: 8 }} />
                      <AvatarFallback style={{ borderRadius: 8, fontSize: 11, background: 'var(--accent-light)', color: 'var(--accent)', fontWeight: 700 }}>
                        {getInitials(u.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{u.full_name}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{total} tâche{total > 1 ? 's' : ''} assignée{total > 1 ? 's' : ''}</p>
                    </div>
                  </div>
                  <div className="ml-11 space-y-1.5">
                    {mt.map(t => (
                      <div key={t.id} className="flex items-center justify-between gap-2">
                        <span className="text-xs truncate flex-1" style={{ color: 'var(--text-secondary)' }}>{t.title}</span>
                        <StatusDot status={t.status} />
                      </div>
                    ))}
                    {total > 3 && (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>+{total - 3} autre{total - 3 > 1 ? 's' : ''}…</p>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
          <Pager page={memberPage} total={memberTotalPages} onChange={setMemberPage} />
        </Section>

      </div>
    </div>
  )
}
