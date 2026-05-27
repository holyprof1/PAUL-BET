'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  collection, getDocs, addDoc, deleteDoc, updateDoc, doc,
  query, where, onSnapshot, serverTimestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { notifyAgency } from '@/lib/notifyAgency'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Plus, ChevronLeft, ChevronRight, Calendar, User, Tag, Building2,
  Clock, AlertTriangle, CheckCircle2, Circle, FileText, Trash2, X,
} from 'lucide-react'
import { TruncatedText } from '@/components/ui/truncated-text'
import { toast } from 'sonner'
import { STATUS_LABELS, PRIORITY_LABELS, cn } from '@/lib/utils'
import { motion, AnimatePresence } from 'framer-motion'

const FullCalendarComponent = dynamic(() => import('@/components/calendar/FullCalendarWrapper'), { ssr: false })

// ── Config types ──────────────────────────────────────────────────────────
const EVENT_TYPES: { key: string; label: string; color: string; bg: string }[] = [
  { key: 'task',     label: 'Tâche',       color: '#4f6ef7', bg: '#eef2ff' },
  { key: 'meeting',  label: 'Réunion',     color: '#a78bfa', bg: '#f5f3ff' },
  { key: 'shoot',    label: 'Captation',   color: '#ec4899', bg: '#fdf2f8' },
  { key: 'delivery', label: 'Livraison',   color: '#f59e0b', bg: '#fffbeb' },
  { key: 'post',     label: 'Post',        color: '#10b981', bg: '#f0fdf9' },
  { key: 'story',    label: 'Story',       color: '#06b6d4', bg: '#ecfeff' },
  { key: 'other',    label: 'Autre',       color: '#94a3b8', bg: '#f8fafc' },
]
const EVENT_COLORS = Object.fromEntries(EVENT_TYPES.map(t => [t.key, t.color]))
const EVENT_TYPE_LABELS = Object.fromEntries(EVENT_TYPES.map(t => [t.key, t.label]))

const DAYS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']

// ── Mini calendrier (light) ───────────────────────────────────────────────
function MiniCalendar({ onDateSelect }: { onDateSelect?: (date: string) => void }) {
  const today = new Date()
  const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1))

  const year  = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startOffset = firstDay === 0 ? 6 : firstDay - 1

  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const isToday = (d: number | null) =>
    !!d && d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  function handleClick(d: number | null) {
    if (!d || !onDateSelect) return
    onDateSelect(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }

  return (
    <div>
      {/* Nav mois */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          {MONTHS_FR[month]} {year}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
            className="w-6 h-6 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-elevated)'; e.currentTarget.style.color = 'var(--text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
            className="w-6 h-6 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-elevated)'; e.currentTarget.style.color = 'var(--text-primary)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* En-têtes jours */}
      <div className="grid grid-cols-7 mb-1">
        {DAYS_FR.map((d, i) => (
          <div key={i} className="text-center text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Grille jours */}
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((d, i) => (
          <button
            key={i}
            onClick={() => handleClick(d)}
            disabled={!d}
            className={cn(
              'h-7 w-7 mx-auto flex items-center justify-center text-xs rounded-full transition-all font-medium',
              !d && 'opacity-0 pointer-events-none',
              d && !isToday(d) && 'hover:bg-[var(--accent-light)] hover:text-[var(--accent)]',
              isToday(d) && 'btn-today font-bold shadow-sm',
            )}
            style={
              isToday(d)
                ? { background: 'var(--accent)', color: '#ffffff' }
                : d ? { color: 'var(--text-secondary)' } : {}
            }
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────
export default function CalendarPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [calendarEvents, setCalendarEvents] = useState<any[]>([])
  const [taskEvents,     setTaskEvents]     = useState<any[]>([])
  const [clients,        setClients]        = useState<{ id: string; name: string; color: string }[]>([])
  const [team,           setTeam]           = useState<{ id: string; full_name: string; avatar_url?: string }[]>([])

  // Filtres actifs (ensemble de types activés)
  const [activeTypes,    setActiveTypes]    = useState<Set<string>>(new Set(EVENT_TYPES.map(t => t.key)))
  const [filterClient,   setFilterClient]   = useState('all')
  const [currentView,    setCurrentView]    = useState('dayGridMonth')
  const [createOpen,     setCreateOpen]     = useState(false)
  const [selectedEvent,  setSelectedEvent]  = useState<any | null>(null)
  const [deletingTask,   setDeletingTask]   = useState(false)

  const [newEvent, setNewEvent] = useState({
    title: '', start: '', start_time: '', end: '', end_time: '',
    type: 'meeting', client_id: 'none', description: '',
  })

  const [eventsVersion,  setEventsVersion]  = useState(0)
  const clientMapRef    = useRef<Record<string, any>>({})
  const unsubTasksRef   = useRef<(() => void) | null>(null)
  const unsubEventsRef  = useRef<(() => void) | null>(null)
  const retryTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef      = useRef(true)
  const currentFCDateRef = useRef<string>('')
  const currentFCViewRef = useRef<string>('dayGridMonth')

  const events = [...calendarEvents, ...taskEvents]

  useEffect(() => {
    mountedRef.current = true
    if (authLoading) return
    if (!user) return
    loadData()

    const onVisible = () => { if (document.visibilityState === 'visible') subscribeToTasks() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      mountedRef.current = false
      document.removeEventListener('visibilitychange', onVisible)
      clearTimeout(retryTimerRef.current ?? undefined)
      unsubTasksRef.current?.()
      unsubEventsRef.current?.()
    }
  }, [authLoading])

  function subscribeToTasks() {
    if (!agencyId) return
    clearTimeout(retryTimerRef.current ?? undefined)
    unsubTasksRef.current?.()
    unsubTasksRef.current = onSnapshot(
      query(collection(db, COLLECTIONS.TASKS), where('agency_id', '==', agencyId)),
      snap => {
        if (!mountedRef.current) return
        const tEvents: any[] = []
        snap.docs.forEach(d => {
          const t = d.data()
          if (!t.due_date) return
          const time = t.due_time || '09:00'
          tEvents.push({
            id: `task-${d.id}`,
            title: `✓ ${t.title}`,
            start: `${t.due_date}T${time}:00`,
            allDay: false,
            backgroundColor: t.status === 'done' ? '#10b981' : t.status === 'overdue' ? '#ef4444' : '#4f6ef7',
            borderColor: 'transparent',
            extendedProps: {
              source: 'task', type: 'task', taskId: d.id,
              taskTitle: t.title, description: t.description,
              status: t.status, priority: t.priority,
              due_date: t.due_date, due_time: t.due_time || null,
              assigned_user: t.assigned_user, client: t.client, tags: t.tags,
            },
          })
        })
        setTaskEvents(tEvents)
      },
      () => {
        unsubTasksRef.current?.()
        unsubTasksRef.current = null
        if (!mountedRef.current) return
        retryTimerRef.current = setTimeout(() => { if (mountedRef.current) subscribeToTasks() }, 4000)
      },
    )
  }

  async function loadData() {
    if (!agencyId) return
    const [clientsSnap, usersSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.CLIENTS), where('agency_id', '==', agencyId))),
      getDocs(query(collection(db, COLLECTIONS.USERS),   where('agency_id', '==', agencyId))),
    ])
    if (!mountedRef.current) return

    const clientMap: Record<string, any> = {}
    clientsSnap.docs.forEach(d => { clientMap[d.id] = { id: d.id, ...d.data() } })
    clientMapRef.current = clientMap
    setClients(Object.values(clientMap).sort((a: any, b: any) => a.name.localeCompare(b.name)))
    setTeam(usersSnap.docs.filter(d => d.data().is_active !== false).map(d => ({ id: d.id, full_name: d.data().full_name, avatar_url: d.data().avatar_url })))

    subscribeToEvents()
    subscribeToTasks()
  }

  function subscribeToEvents() {
    if (!agencyId) return
    unsubEventsRef.current?.()
    unsubEventsRef.current = onSnapshot(
      query(collection(db, COLLECTIONS.EVENTS), where('agency_id', '==', agencyId)),
      snap => {
        if (!mountedRef.current) return
        const clientMap = clientMapRef.current
        const fixedEvents: any[] = []
        snap.docs.forEach(d => {
          const e = d.data()
          const client = e.client_id ? clientMap[e.client_id] : null
          const time     = e.start_time || '09:00'
          const startStr = `${e.start}T${time}:00`
          const endStr   = e.end ? `${e.end}T${e.end_time || time}:00` : undefined
          const evType   = e.type || 'other'
          fixedEvents.push({
            id: d.id, title: e.title,
            start: startStr, end: endStr, allDay: false,
            backgroundColor: (evType === 'post' || evType === 'story')
              ? EVENT_COLORS[evType]
              : client?.color || EVENT_COLORS[evType] || EVENT_COLORS.other,
            borderColor: 'transparent',
            extendedProps: {
              source: 'event', type: evType, title: e.title,
              description: e.description, client,
              rawStart: startStr, rawEnd: endStr, start_time: e.start_time,
              eventId: d.id,
              editorialPostId: e.editorial_post_id || null,
            },
          })
        })
        setCalendarEvents(fixedEvents)
        setEventsVersion(v => v + 1)
      },
      () => {
        // On error, retry after 4 seconds
        if (!mountedRef.current) return
        setTimeout(() => { if (mountedRef.current) subscribeToEvents() }, 4000)
      }
    )
  }

  async function createEvent() {
    if (!newEvent.title.trim() || !newEvent.start) return toast.error('Titre et date requis')
    const clientId = newEvent.client_id === 'none' ? null : newEvent.client_id
    const startStr = newEvent.start_time ? `${newEvent.start}T${newEvent.start_time}:00` : newEvent.start
    const endStr   = newEvent.end ? (newEvent.end_time ? `${newEvent.end}T${newEvent.end_time}:00` : newEvent.end) : null
    const docRef = await addDoc(collection(db, COLLECTIONS.EVENTS), {
      title: newEvent.title, start: newEvent.start,
      start_time: newEvent.start_time || null, end: newEvent.end || null,
      end_time: newEvent.end_time || null, all_day: !newEvent.start_time,
      type: newEvent.type, client_id: clientId,
      description: newEvent.description || null,
      agency_id: agencyId,
      created_by: user!.id, created_at: serverTimestamp(),
    })
    const client = clients.find(c => c.id === clientId)
    setCalendarEvents(prev => [...prev, {
      id: docRef.id, title: newEvent.title,
      start: startStr, end: endStr || undefined,
      allDay: !newEvent.start_time,
      backgroundColor: client?.color || EVENT_COLORS[newEvent.type],
      borderColor: 'transparent',
      extendedProps: { source: 'event', type: newEvent.type, title: newEvent.title, description: newEvent.description, client, rawStart: startStr, rawEnd: endStr, start_time: newEvent.start_time, eventId: docRef.id },
    }])
    setCreateOpen(false)
    setNewEvent({ title: '', start: '', start_time: '', end: '', end_time: '', type: 'meeting', client_id: 'none', description: '' })
    toast.success('Événement créé ✅')

    const clientName = clients.find(c => c.id === clientId)?.name
    notifyAgency(agencyId!, {
      type: 'activity',
      title: '📅 Nouvel événement planifié',
      message: `${user!.full_name} a planifié "${newEvent.title}"${clientName ? ` pour ${clientName}` : ''} le ${newEvent.start}.`,
      link: '/calendar',
      actor_name: user!.full_name,
      actor_uid: user!.id,
    })
  }

  async function deleteTaskFromCalendar() {
    if (!ep?.taskId) return
    setDeletingTask(true)
    try {
      // 1. Supprimer la tâche
      await deleteDoc(doc(db, COLLECTIONS.TASKS, ep.taskId))

      // 2. Supprimer les événements calendrier liés à cette tâche
      const evSnap = await getDocs(query(collection(db, COLLECTIONS.EVENTS), where('task_id', '==', ep.taskId)))
      for (const d of evSnap.docs) await deleteDoc(d.ref)

      // 3. Nettoyer le task_id sur le post de production lié (par production_post_id ou task_id)
      const prodByTaskId = await getDocs(query(
        collection(db, COLLECTIONS.PRODUCTION_POSTS),
        where('task_id', '==', ep.taskId),
      ))
      for (const d of prodByTaskId.docs) {
        await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, d.id), {
          task_id: null,
          delivery_event_id: null,
        })
      }

      toast.success('Tâche supprimée ✅')
      setSelectedEvent(null)
    } catch { toast.error('Erreur lors de la suppression') }
    finally { setDeletingTask(false) }
  }

  async function deleteEventFromCalendar() {
    if (!ep?.eventId) return
    setDeletingTask(true)
    try {
      // 1. Supprimer l'événement calendrier
      await deleteDoc(doc(db, COLLECTIONS.EVENTS, ep.eventId))

      // 2. Si c'est un post/story éditorial → cascade complète
      if (ep.editorialPostId) {
        // Posts de production liés → tâches + événements deadline → production posts
        const prodSnap = await getDocs(query(
          collection(db, COLLECTIONS.PRODUCTION_POSTS),
          where('editorial_post_id', '==', ep.editorialPostId),
        ))
        for (const d of prodSnap.docs) {
          const prod = d.data()
          if (prod.task_id) {
            try { await deleteDoc(doc(db, COLLECTIONS.TASKS, prod.task_id)) } catch {}
          } else {
            const taskSnap = await getDocs(query(
              collection(db, COLLECTIONS.TASKS),
              where('production_post_id', '==', d.id),
            ))
            for (const t of taskSnap.docs) await deleteDoc(t.ref)
          }
          if (prod.delivery_event_id) {
            try { await deleteDoc(doc(db, COLLECTIONS.EVENTS, prod.delivery_event_id)) } catch {}
          }
          await deleteDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, d.id))
        }
        // Supprimer le post éditorial lui-même
        await deleteDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, ep.editorialPostId))
        toast.success('Post supprimé du calendrier éditorial et de la production ✅')
      } else {
        toast.success('Événement supprimé ✅')
      }

      setSelectedEvent(null)
    } catch { toast.error('Erreur lors de la suppression') }
    finally { setDeletingTask(false) }
  }

  function toggleType(key: string) {
    setActiveTypes(prev => {
      const next = new Set(prev)
      if (next.has(key)) { if (next.size > 1) next.delete(key) }
      else next.add(key)
      return next
    })
  }

  const filtered = events.filter(e => {
    if (currentView === 'dayGridMonth' && e.extendedProps?.source === 'task') return false
    return (
      activeTypes.has(e.extendedProps?.type || 'other') &&
      (filterClient === 'all' || e.extendedProps?.client?.id === filterClient)
    )
  })

  const ep = selectedEvent
  const isTask = ep?.source === 'task'
  const canDeleteTask = user && ['ceo', 'manager'].includes(user.role?.toLowerCase?.() ?? '')

  function formatDate(d: string) {
    if (!d) return '—'
    return new Date(d + (d.includes('T') ? '' : 'T12:00:00')).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    })
  }

  // Comptage par type pour le badge
  const typeCounts = Object.fromEntries(EVENT_TYPES.map(t => [
    t.key, events.filter(e => e.extendedProps?.type === t.key).length,
  ]))

  const getInitials = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()

  return (
    // -m-6 annule le padding de AppLayout pour aller bord à bord
    <div className="flex -m-6 overflow-hidden" style={{ height: 'calc(100vh - 0px)', minHeight: 600 }}>

      {/* ══════════════════ SIDEBAR GAUCHE ══════════════════ */}
      <aside
        className="flex flex-col overflow-y-auto shrink-0 gap-3 p-3"
        style={{
          width: 264,
          background: 'var(--bg-base)',
          borderRight: '1px solid var(--border-subtle)',
        }}
      >
        {/* ── Bouton principal ── */}
        <motion.button
          whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
          onClick={() => setCreateOpen(true)}
          className="btn-accent w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Nouvel événement
        </motion.button>

        {/* ── Box : Mini calendrier ── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="rounded-2xl p-4"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
        >
          <MiniCalendar
            onDateSelect={date => { setNewEvent(p => ({ ...p, start: date })); setCreateOpen(true) }}
          />
        </motion.div>

        {/* ── Box : Filtres par type ── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="rounded-2xl p-4"
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
        >
          <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
            Catégories
          </p>
          <div className="space-y-1">
            {EVENT_TYPES.map(t => (
              <button
                key={t.key}
                onClick={() => toggleType(t.key)}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition-all text-left"
                style={{
                  background: activeTypes.has(t.key) ? t.color + '12' : 'transparent',
                }}
                onMouseEnter={e => { if (!activeTypes.has(t.key)) e.currentTarget.style.background = 'var(--bg-elevated)' }}
                onMouseLeave={e => { e.currentTarget.style.background = activeTypes.has(t.key) ? t.color + '12' : 'transparent' }}
              >
                {/* Checkbox stylisée */}
                <div
                  className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-all"
                  style={{
                    background: activeTypes.has(t.key) ? t.color : 'transparent',
                    border: `2px solid ${activeTypes.has(t.key) ? t.color : 'var(--border-default)'}`,
                  }}
                >
                  {activeTypes.has(t.key) && (
                    <svg viewBox="0 0 10 8" className="w-2.5 h-2">
                      <path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
                    </svg>
                  )}
                </div>
                {/* Dot couleur */}
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: t.color }}
                />
                <span
                  className="text-sm flex-1 transition-colors"
                  style={{ color: activeTypes.has(t.key) ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: activeTypes.has(t.key) ? 600 : 400 }}
                >
                  {t.label}
                </span>
                {typeCounts[t.key] > 0 && (
                  <span
                    className="text-xs rounded-full px-1.5 py-0.5 font-semibold shrink-0"
                    style={{ background: t.color + '20', color: t.color }}
                  >
                    {typeCounts[t.key]}
                  </span>
                )}
              </button>
            ))}
          </div>
        </motion.div>

        {/* ── Box : Clients ── */}
        {clients.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="rounded-2xl p-4"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
          >
            <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
              Clients
            </p>
            <div className="space-y-1">
              {/* Tous */}
              <button
                onClick={() => setFilterClient('all')}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition-all text-left"
                style={{ background: filterClient === 'all' ? 'var(--accent-light)' : 'transparent' }}
                onMouseEnter={e => { if (filterClient !== 'all') e.currentTarget.style.background = 'var(--bg-elevated)' }}
                onMouseLeave={e => { e.currentTarget.style.background = filterClient === 'all' ? 'var(--accent-light)' : 'transparent' }}
              >
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--accent)' }} />
                <span className="text-sm" style={{ color: filterClient === 'all' ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: filterClient === 'all' ? 600 : 400 }}>
                  Tous les clients
                </span>
              </button>
              {clients.map(c => (
                <button
                  key={c.id}
                  onClick={() => setFilterClient(c.id === filterClient ? 'all' : c.id)}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl transition-all text-left"
                  style={{ background: filterClient === c.id ? (c.color || 'var(--accent)') + '15' : 'transparent' }}
                  onMouseEnter={e => { if (filterClient !== c.id) e.currentTarget.style.background = 'var(--bg-elevated)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = filterClient === c.id ? (c.color || 'var(--accent)') + '15' : 'transparent' }}
                >
                  <div
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                    style={{ background: c.color || 'var(--accent)' }}
                  >
                    {c.name[0].toUpperCase()}
                  </div>
                  <span
                    className="text-sm truncate flex-1"
                    style={{ color: filterClient === c.id ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: filterClient === c.id ? 600 : 400 }}
                  >
                    {c.name}
                  </span>
                  {filterClient === c.id && (
                    <X className="h-3 w-3 shrink-0" style={{ color: c.color || 'var(--accent)' }} />
                  )}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* ── Box : Équipe ── */}
        {team.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="rounded-2xl p-4"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
          >
            <p className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
              Équipe
            </p>
            <div className="flex flex-wrap gap-2">
              {team.slice(0, 10).map((m, i) => (
                <div
                  key={m.id}
                  title={m.full_name}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white cursor-default"
                  style={{ background: `hsl(${(i * 47) % 360}, 60%, 55%)`, boxShadow: '0 2px 6px rgba(0,0,0,0.12)' }}
                >
                  {getInitials(m.full_name)}
                </div>
              ))}
            </div>
          </motion.div>
        )}

      </aside>

      {/* ══════════════════ MAIN CALENDRIER ══════════════════ */}
      <div className="flex-1 flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)' }}>

        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between shrink-0"
          style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Calendrier</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Filtre client rapide */}
            {filterClient !== 'all' && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white"
                style={{ background: clients.find(c => c.id === filterClient)?.color || 'var(--accent)' }}
                onClick={() => setFilterClient('all')}
              >
                {clients.find(c => c.id === filterClient)?.name}
                <X className="h-3 w-3" />
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              onClick={() => setCreateOpen(true)}
              className="btn-accent flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              Ajouter
            </motion.button>
          </div>
        </div>

        {/* Calendrier FullCalendar */}
        <div className="flex-1 overflow-auto">
          <div
            className="h-full
              [&_.fc]:h-full
              [&_.fc-toolbar]:px-4 [&_.fc-toolbar]:pt-3 [&_.fc-toolbar]:pb-2
              [&_.fc-toolbar-title]:text-base [&_.fc-toolbar-title]:font-bold
              [&_.fc-button]:!rounded-xl [&_.fc-button]:!text-sm [&_.fc-button]:!font-semibold [&_.fc-button]:!px-3 [&_.fc-button]:!py-1.5
              [&_.fc-button]:!bg-transparent [&_.fc-button]:!border [&_.fc-button]:!border-[var(--border-default)] [&_.fc-button]:!text-[var(--text-secondary)]
              [&_.fc-button:hover]:!bg-[var(--bg-elevated)] [&_.fc-button:hover]:!text-[var(--text-primary)]
              [&_.fc-button-active]:!bg-[var(--accent)] [&_.fc-button-active]:!border-[var(--accent)] [&_.fc-button-active]:!text-white
              [&_.fc-today-button]:!bg-[var(--accent)] [&_.fc-today-button]:!border-[var(--accent)] [&_.fc-today-button]:!text-white
              [&_.fc-event]:cursor-pointer [&_.fc-event]:!rounded-lg
              [&_.fc-daygrid-event]:!rounded-lg [&_.fc-daygrid-event]:font-medium [&_.fc-daygrid-event]:!text-xs
              [&_.fc-timegrid-event]:!rounded-xl [&_.fc-timegrid-event]:font-medium
              [&_.fc-timegrid-slot-label]:text-xs [&_.fc-timegrid-slot-label]:!text-[var(--text-muted)]
              [&_.fc-col-header-cell]:font-semibold [&_.fc-col-header-cell]:text-sm [&_.fc-col-header-cell]:!text-[var(--text-secondary)]
              [&_.fc-day-today]:!bg-[var(--accent-light)]
              [&_.fc-scrollgrid]:!border-[var(--border-subtle)]
              [&_.fc-scrollgrid-sync-table]:!border-[var(--border-subtle)]
              [&_td]:!border-[var(--border-subtle)]
              [&_th]:!border-[var(--border-subtle)]
            "
            style={{ background: 'var(--bg-surface)' }}
          >
            <FullCalendarComponent
              key={eventsVersion}
              events={filtered}
              initialView={currentFCViewRef.current || 'dayGridMonth'}
              initialDate={currentFCDateRef.current || undefined}
              onDateClick={(date: string) => { setNewEvent(p => ({ ...p, start: date })); setCreateOpen(true) }}
              onEventClick={(event: any) => setSelectedEvent(event.extendedProps)}
              onViewChange={(viewName, currentStart) => {
                setCurrentView(viewName)
                currentFCViewRef.current = viewName
                currentFCDateRef.current = currentStart
              }}
              height="100%"
            />
          </div>
        </div>
      </div>

      {/* ── Dialog : détail événement ── */}
      <Dialog open={!!selectedEvent} onOpenChange={open => { if (!open) setSelectedEvent(null) }}>
        <DialogContent className="max-w-md">
          {ep && (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <div className="w-3 h-3 rounded-full shrink-0 mt-1.5"
                    style={{ backgroundColor: EVENT_COLORS[ep.type] || EVENT_COLORS.other }} />
                  <DialogTitle className="text-base leading-snug" style={{ color: 'var(--text-primary)' }}>
                    {isTask ? ep.taskTitle : ep.title}
                  </DialogTitle>
                </div>
              </DialogHeader>
              <div className="space-y-3 pt-1">
                {/* Type badge */}
                <div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-white"
                    style={{ backgroundColor: EVENT_COLORS[ep.type] || EVENT_COLORS.other }}>
                    {EVENT_TYPE_LABELS[ep.type] || ep.type}
                  </span>
                </div>
                {/* Statut + Priorité (tâches) */}
                {isTask && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                      style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                      {ep.status === 'done' ? <CheckCircle2 className="h-3 w-3 text-emerald-500" /> : ep.status === 'overdue' ? <AlertTriangle className="h-3 w-3 text-red-500" /> : <Circle className="h-3 w-3 text-gray-400" />}
                      {STATUS_LABELS[ep.status]}
                    </span>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                      {PRIORITY_LABELS[ep.priority]}
                    </span>
                  </div>
                )}
                <div className="pt-2 space-y-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  {/* Date */}
                  <div className="flex items-start gap-2.5 text-sm">
                    <Calendar className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <div>
                      <p className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Date</p>
                      <p className="font-medium capitalize" style={{ color: 'var(--text-primary)' }}>
                        {formatDate(isTask ? ep.due_date : ep.rawStart)}
                      </p>
                      {(isTask ? ep.due_time : ep.start_time) && (
                        <p className="flex items-center gap-1 text-sm font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>
                          <Clock className="h-3.5 w-3.5" />
                          {isTask ? ep.due_time : ep.start_time}
                        </p>
                      )}
                    </div>
                  </div>
                  {/* Client */}
                  {ep.client && (
                    <div className="flex items-start gap-2.5 text-sm">
                      <Building2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <p className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Client</p>
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 rounded shrink-0" style={{ backgroundColor: ep.client.color || '#3b82f6' }} />
                          <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{ep.client.name}</p>
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Assigné */}
                  {isTask && ep.assigned_user && (
                    <div className="flex items-start gap-2.5 text-sm">
                      <User className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <p className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Assigné à</p>
                        <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{ep.assigned_user.full_name}</p>
                      </div>
                    </div>
                  )}
                  {/* Description */}
                  {ep.description && (
                    <div className="flex items-start gap-2.5 text-sm">
                      <FileText className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <p className="text-xs mb-0.5" style={{ color: 'var(--text-muted)' }}>Description</p>
                        <p style={{ color: 'var(--text-secondary)' }}>
                          <TruncatedText text={ep.description} maxChars={120} label="Description" />
                        </p>
                      </div>
                    </div>
                  )}
                  {/* Tags */}
                  {isTask && ep.tags?.length > 0 && (
                    <div className="flex items-start gap-2.5 text-sm">
                      <Tag className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <div className="flex gap-1.5 flex-wrap">
                        {ep.tags.map((tag: string) => (
                          <span key={tag} className="text-xs px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="pt-2 flex gap-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                {isTask && canDeleteTask && (
                  <Button variant="destructive" className="flex-1" onClick={deleteTaskFromCalendar} disabled={deletingTask}>
                    <Trash2 className="h-4 w-4 mr-2" />
                    {deletingTask ? 'Suppression…' : 'Supprimer'}
                  </Button>
                )}
                {!isTask && ep?.eventId && (
                  <Button variant="destructive" className="flex-1" onClick={deleteEventFromCalendar} disabled={deletingTask}>
                    <Trash2 className="h-4 w-4 mr-2" />
                    {deletingTask ? 'Suppression…' : 'Supprimer'}
                  </Button>
                )}
                <Button variant="outline" className="flex-1" onClick={() => setSelectedEvent(null)}>Fermer</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Dialog : créer un événement ── */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nouvel événement</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-1">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Titre *</label>
              <Input value={newEvent.title} onChange={e => setNewEvent(p => ({ ...p, title: e.target.value }))} placeholder="Titre de l'événement" />
            </div>
            {/* Type */}
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Type</label>
              <div className="flex flex-wrap gap-2">
                {EVENT_TYPES.filter(t => t.key !== 'task').map(t => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setNewEvent(p => ({ ...p, type: t.key }))}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-all"
                    style={{
                      borderColor: newEvent.type === t.key ? t.color : 'transparent',
                      background:  newEvent.type === t.key ? t.color + '18' : 'var(--bg-elevated)',
                      color:       newEvent.type === t.key ? t.color : 'var(--text-muted)',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Date de début *</label>
                <Input type="date" value={newEvent.start} onChange={e => setNewEvent(p => ({ ...p, start: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Heure de début</label>
                <Input type="time" value={newEvent.start_time} onChange={e => setNewEvent(p => ({ ...p, start_time: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Date de fin</label>
                <Input type="date" value={newEvent.end} onChange={e => setNewEvent(p => ({ ...p, end: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Heure de fin</label>
                <Input type="time" value={newEvent.end_time} onChange={e => setNewEvent(p => ({ ...p, end_time: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Client</label>
              <Select value={newEvent.client_id} onValueChange={v => setNewEvent(p => ({ ...p, client_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucun</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Description</label>
              <Input value={newEvent.description} onChange={e => setNewEvent(p => ({ ...p, description: e.target.value }))} placeholder="Optionnel..." />
            </div>
            <div className="flex gap-3">
              <Button onClick={createEvent} className="flex-1">Créer l'événement</Button>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Annuler</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
