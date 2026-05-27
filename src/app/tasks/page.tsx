'use client'
import { useEffect, useState } from 'react'
import {
  collection, getDocs, addDoc,
  updateDoc, deleteDoc, doc, serverTimestamp, query, where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { Task, TaskStatus, TaskPriority, TaskSource } from '@/types'
import { notifyAgency } from '@/lib/notifyAgency'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn, getDueDateLabel, STATUS_LABELS, PRIORITY_LABELS, getInitials, JOB_TITLE_LABELS } from '@/lib/utils'
import { Plus, Search, Calendar, AlertTriangle, Trash2, MoreHorizontal, Tag, Activity, CheckCircle2 } from 'lucide-react'
import { TruncatedText } from '@/components/ui/truncated-text'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'

// ── Config colonnes ────────────────────────────────────────────────────────
const COLUMNS: { status: TaskStatus; label: string; bg: string; accent: string }[] = [
  { status: 'todo',        label: 'À faire',   bg: 'var(--bg-elevated)', accent: '#94a3b8' },
  { status: 'in_progress', label: 'En cours',  bg: '#eef2ff',            accent: '#4f6ef7' },
  { status: 'done',        label: 'Terminé',   bg: '#f0fdf9',            accent: '#10b981' },
  { status: 'overdue',     label: 'En retard', bg: '#fff5f5',            accent: '#ef4444' },
]

// ── Tags priorité ──────────────────────────────────────────────────────────
const PTAG: Record<string, { label: string; bg: string; color: string }> = {
  urgent: { label: 'Urgent',  bg: 'linear-gradient(135deg,#f07b6b,#f4a89a)', color: '#fff' },
  high:   { label: 'Haute',   bg: 'linear-gradient(135deg,#f59e0b,#fbbf24)', color: '#fff' },
  medium: { label: 'Moyenne', bg: 'linear-gradient(135deg,#4f6ef7,#7c9ff5)', color: '#fff' },
  low:    { label: 'Basse',   bg: 'linear-gradient(135deg,#43c6ac,#6edcc4)', color: '#fff' },
}

// ── Badge origine de la tâche ──────────────────────────────────────────────
const SOURCE_TAG: Record<TaskSource, { label: string; bg: string; color: string; emoji: string }> = {
  post:       { label: 'Post',        bg: '#ede9fe', color: '#7c3aed', emoji: '📸' },
  story:      { label: 'Story',       bg: '#fce7f3', color: '#be185d', emoji: '📱' },
  production: { label: 'Production',  bg: '#fff7ed', color: '#c2410c', emoji: '⚙️' },
  notepad:    { label: 'Bloc-note',   bg: '#fef9c3', color: '#854d0e', emoji: '📝' },
  task:       { label: 'Tâche',       bg: '#f0f9ff', color: '#0369a1', emoji: '✅' },
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'À l\'instant'
  if (m < 60) return `Il y a ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `Il y a ${h}h`
  const d = Math.floor(h / 24)
  if (d === 1) return 'Hier'
  return `Il y a ${d}j`
}

// ── Barre de progression ───────────────────────────────────────────────────
function ProgressBar({ done, total, color }: { done: number; total: number; color: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
        <span className="font-medium truncate">{done}/{total} terminées</span>
        <span className="font-semibold shrink-0 ml-2">{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ background: color }}
        />
      </div>
    </div>
  )
}

// ── Card Kanban ────────────────────────────────────────────────────────────
function TaskCard({
  task, accent, onStatusChange, onDelete, isDragging,
}: {
  task: Task; accent: string; isDragging?: boolean
  onStatusChange: (id: string, s: TaskStatus) => void
  onDelete: (task: Task) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const isLate = task.due_date && task.due_date < new Date().toISOString().split('T')[0] && task.status !== 'done'
  const tag = PTAG[task.priority] || PTAG.medium

  return (
    <div
      className="group relative rounded-2xl p-4 space-y-3 transition-shadow"
      style={{
        background: 'var(--bg-surface)',
        boxShadow: isDragging ? '0 8px 30px rgba(0,0,0,0.18)' : '0 2px 10px rgba(0,0,0,0.06)',
        border: isDragging ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
        transform: isDragging ? 'rotate(1.5deg)' : undefined,
      }}
    >
      {/* Tag priorité + menu */}
      <div className="flex items-center justify-between">
        <span
          className="text-xs font-semibold px-2.5 py-1 rounded-full"
          style={{ background: tag.bg, color: tag.color }}
        >
          {tag.label}
        </span>
        <div className="relative">
          <button
            onClick={() => setMenuOpen(v => !v)}
            className="opacity-0 group-hover:opacity-100 flex items-center justify-center w-6 h-6 rounded-md transition-all"
            style={{ color: 'var(--text-muted)' }}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: -4 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-7 z-20 w-40 rounded-xl overflow-hidden py-1"
                style={{ background: 'var(--bg-surface)', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-subtle)' }}
                onBlur={() => setMenuOpen(false)}
              >
                {COLUMNS.filter(c => c.status !== task.status).map(c => (
                  <button
                    key={c.status}
                    onClick={() => { onStatusChange(task.id, c.status); setMenuOpen(false) }}
                    className="w-full text-left px-3 py-1.5 text-xs transition-colors"
                    style={{ color: 'var(--text-secondary)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    → {c.label}
                  </button>
                ))}
                <div className="my-1" style={{ borderTop: '1px solid var(--border-subtle)' }} />
                <button
                  onClick={() => { onDelete(task); setMenuOpen(false) }}
                  className="w-full text-left px-3 py-1.5 text-xs text-red-500 transition-colors"
                  onMouseEnter={e => (e.currentTarget.style.background = '#fee2e2')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  Supprimer
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Titre + badge source */}
      <div className="space-y-1.5">
        <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
          <TruncatedText text={task.title} maxChars={60} label="Titre de la tâche" />
        </p>
        {task.task_source && task.task_source !== 'task' && (() => {
          const src = SOURCE_TAG[task.task_source]
          return (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
              style={{ background: src.bg, color: src.color }}
            >
              {src.emoji} {src.label}
            </span>
          )
        })()}
      </div>

      {/* Description */}
      {task.description && (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          <TruncatedText text={task.description} maxChars={90} label={task.title} />
        </p>
      )}

      {/* Meta row */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3 text-xs" style={{ color: isLate ? '#ef4444' : 'var(--text-muted)' }}>
          {isLate && <AlertTriangle className="h-3 w-3 text-red-500 shrink-0" />}
          {task.due_date && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {getDueDateLabel(task.due_date)}
            </span>
          )}
          {task.tags && task.tags.length > 0 && (
            <span className="flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <Tag className="h-3 w-3" />
              {task.tags.length}
            </span>
          )}
        </div>
        {task.assigned_user && (
          <Avatar className="h-6 w-6 shrink-0" style={{ borderRadius: 6 } as React.CSSProperties}>
            <AvatarImage src={(task.assigned_user as any).avatar_url} style={{ borderRadius: 6 }} />
            <AvatarFallback style={{ borderRadius: 6, fontSize: 9, fontWeight: 700, background: accent + '25', color: accent }}>
              {getInitials(task.assigned_user.full_name)}
            </AvatarFallback>
          </Avatar>
        )}
      </div>

      {/* Client chip */}
      {task.client && (
        <div className="flex items-center">
          <span
            className="text-xs px-2 py-0.5 rounded-full font-medium"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
          >
            {task.client.name}
          </span>
        </div>
      )}
    </div>
  )
}

const TASKS_PER_COL = 10

// ── Page principale ────────────────────────────────────────────────────────
export default function TasksPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [tasks,   setTasks]   = useState<Task[]>([])
  const [clients, setClients] = useState<{ id: string; name: string; color?: string }[]>([])
  const [team,    setTeam]    = useState<{ id: string; full_name: string; role: string; job_title?: string }[]>([])
  const [search,        setSearch]        = useState('')
  const [filterStatus,  setFilterStatus]  = useState('all')
  const [filterMember,  setFilterMember]  = useState('all')
  const [filterSource,  setFilterSource]  = useState('all')
  const [filterClient,  setFilterClient]  = useState('all')
  const [colPages, setColPages] = useState<Record<string, number>>({
    todo: 1, in_progress: 1, done: 1, overdue: 1,
  })
  const [loading,       setLoading]       = useState(true)
  const [createOpen,   setCreateOpen]   = useState(false)
  const [formErrors,   setFormErrors]   = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)
  const [deleting,     setDeleting]     = useState(false)

  const [newTask, setNewTask] = useState({
    title: '', description: '', status: 'todo' as TaskStatus,
    priority: 'medium' as TaskPriority, due_date: '', due_time: '',
    assigned_to: '', client_id: '', tags: '',
  })

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    loadData()
  }, [authLoading])

  useEffect(() => { loadTeam() }, [])
  useEffect(() => { if (createOpen) loadTeam() }, [createOpen])
  // Remettre à la page 1 quand les filtres changent
  useEffect(() => {
    setColPages({ todo: 1, in_progress: 1, done: 1, overdue: 1 })
  }, [search, filterStatus, filterMember, filterSource, filterClient])

  async function loadTeam() {
    if (!agencyId) return
    const snap = await getDocs(query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)))
    setTeam(
      snap.docs
        .filter(d => d.data().is_active !== false)
        .map(d => ({ id: d.id, full_name: d.data().full_name, role: d.data().role || 'employee', job_title: d.data().job_title }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
    )
  }

  async function loadData() {
    if (!agencyId) return
    const [tasksSnap, clientsSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.TASKS),   where('agency_id', '==', agencyId))),
      getDocs(query(collection(db, COLLECTIONS.CLIENTS), where('agency_id', '==', agencyId))),
    ])
    const allTasks = tasksSnap.docs
      .map(d => convertDoc<Task>(d.id, d.data()))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    setTasks(allTasks)
    setClients(clientsSnap.docs.map(d => ({ id: d.id, name: d.data().name, color: d.data().color })).sort((a, b) => a.name.localeCompare(b.name)))
    await loadTeam()
    setLoading(false)
  }

  async function createTask() {
    const errs: Record<string, string> = {}
    if (!newTask.title.trim())       errs.title       = 'Le titre est requis'
    if (!newTask.description.trim()) errs.description = 'La description est requise'
    if (!newTask.due_date)           errs.due_date    = "La date d'échéance est requise"
    if (!newTask.due_time)           errs.due_time    = "L'heure est requise"
    if (!newTask.assigned_to)        errs.assigned_to = 'Veuillez assigner la tâche'
    // client_id optionnel : vide = "Autres"
    if (Object.keys(errs).length > 0) { setFormErrors(errs); toast.error('Veuillez remplir tous les champs obligatoires'); return }
    setFormErrors({})

    const assignedMember = team.find(m => m.id === newTask.assigned_to)
    const realClientId = newTask.client_id && newTask.client_id !== '__none__' ? newTask.client_id : null
    const clientObj = realClientId ? clients.find(c => c.id === realClientId) : null

    const docRef = await addDoc(collection(db, COLLECTIONS.TASKS), {
      title: newTask.title, description: newTask.description,
      status: newTask.status, priority: newTask.priority,
      due_date: newTask.due_date, due_time: newTask.due_time,
      assigned_to: newTask.assigned_to,
      assigned_user: assignedMember ? { full_name: assignedMember.full_name } : null,
      client_id: realClientId,
      client: clientObj ? { name: clientObj.name } : null,
      created_by: user!.id,
      agency_id: agencyId,
      tags: newTask.tags ? newTask.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      alarm_sent: false, reminders_sent: [],
      created_at: serverTimestamp(), updated_at: serverTimestamp(),
    })

    const newT: Task = {
      id: docRef.id,
      title: newTask.title, description: newTask.description,
      status: newTask.status, priority: newTask.priority,
      due_date: newTask.due_date || undefined,
      assigned_to: newTask.assigned_to || undefined,
      assigned_user: assignedMember as any,
      client_id: realClientId || undefined,
      client: clientObj as any,
      created_by: user!.id,
      tags: newTask.tags ? newTask.tags.split(',').map(t => t.trim()) : [],
      alarm_sent: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    setTasks(prev => [newT, ...prev])
    setNewTask({ title: '', description: '', status: 'todo', priority: 'medium', due_date: '', due_time: '', assigned_to: '', client_id: '', tags: '' })
    setCreateOpen(false)
    toast.success('Tâche créée ✅')

    // Notifier tous les membres de l'agence
    const assignedName = assignedMember?.full_name ?? 'quelqun'
    notifyAgency(agencyId!, {
      type: 'activity',
      title: '📋 Nouvelle tâche créée',
      message: `${user!.full_name} a créé la tâche "${newTask.title}" assignée à ${assignedName}.`,
      link: '/tasks',
      task_id: docRef.id,
      actor_name: user!.full_name,
      actor_uid: user!.id,
    })
  }

  async function updateTaskStatus(taskId: string, status: TaskStatus) {
    await updateDoc(doc(db, COLLECTIONS.TASKS, taskId), { status, updated_at: serverTimestamp() })
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t))

    // Notifier quand une tâche est terminée
    if (status === 'done') {
      const task = tasks.find(t => t.id === taskId)
      if (task) {
        notifyAgency(agencyId!, {
          type: 'activity',
          title: '✅ Tâche terminée',
          message: `${user!.full_name} a marqué "${task.title}" comme terminée.`,
          link: '/tasks',
          task_id: taskId,
          actor_name: user!.full_name,
          actor_uid: user!.id,
        })
      }
    }
  }

  async function handleDragEnd(result: DropResult) {
    const { destination, source, draggableId } = result
    if (!destination) return
    if (destination.droppableId === source.droppableId && destination.index === source.index) return
    const newStatus = destination.droppableId as TaskStatus
    await updateTaskStatus(draggableId, newStatus)
  }

  async function deleteTask() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteDoc(doc(db, COLLECTIONS.TASKS, deleteTarget.id))
      const eventsSnap = await getDocs(query(collection(db, COLLECTIONS.EVENTS), where('task_id', '==', deleteTarget.id)))
      for (const d of eventsSnap.docs) await deleteDoc(d.ref)
      setTasks(prev => prev.filter(t => t.id !== deleteTarget.id))
      toast.success('Tâche supprimée')
      setDeleteTarget(null)
    } catch { toast.error('Erreur lors de la suppression') }
    finally { setDeleting(false) }
  }

  const role = user?.role?.toLowerCase?.() ?? ''
  const assignableTeam = !user ? [] : role === 'ceo' ? team : role === 'manager' ? team.filter(m => m.role === 'employee' || m.id === user.id) : team.filter(m => m.id === user.id)

  const filtered = tasks.filter(t =>
    (!search || t.title.toLowerCase().includes(search.toLowerCase())) &&
    (filterStatus === 'all' || t.status === filterStatus) &&
    (filterMember === 'all' || t.assigned_to === filterMember) &&
    (filterSource === 'all' || (t.task_source || 'task') === filterSource) &&
    (filterClient === 'all' || (filterClient === '__none__' ? !t.client_id : t.client_id === filterClient))
  )
  const allByStatus = (s: TaskStatus) => filtered.filter(t => t.status === s)
  const byStatus    = (s: TaskStatus) => {
    const page = colPages[s] ?? 1
    const start = (page - 1) * TASKS_PER_COL
    return allByStatus(s).slice(start, start + TASKS_PER_COL)
  }
  const totalPages  = (s: TaskStatus) => Math.ceil(allByStatus(s).length / TASKS_PER_COL)
  const goToPage    = (s: TaskStatus, page: number) =>
    setColPages(prev => ({ ...prev, [s]: page }))

  // ── Données sidebar ──
  // Progression par client
  const clientProgress = clients
    .map(c => {
      const ct = tasks.filter(t => t.client_id === c.id)
      return { ...c, total: ct.length, done: ct.filter(t => t.status === 'done').length }
    })
    .filter(c => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)

  // Progression par priorité
  const prioProgress = (['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map(p => ({
    p, total: tasks.filter(t => t.priority === p).length,
    done: tasks.filter(t => t.priority === p && t.status === 'done').length,
  })).filter(x => x.total > 0)

  // Activité récente = 6 dernières tâches créées
  const recentTasks = [...tasks]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6)

  const PCOLORS: Record<string, string> = { urgent: '#ef4444', high: '#f59e0b', medium: '#4f6ef7', low: '#10b981' }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: 'var(--accent)' }} />
    </div>
  )

  return (
    <div className="flex flex-col gap-5 h-full">

      {/* ── Header ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Tâches</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {tasks.length} tâche{tasks.length > 1 ? 's' : ''} au total
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: 'var(--text-muted)' }} />
            <Input
              className="pl-9 w-56"
              placeholder="Rechercher..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>

          <Select value={filterSource} onValueChange={setFilterSource}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les sources</SelectItem>
              <SelectItem value="task">✅ Tâches</SelectItem>
              <SelectItem value="post">📸 Posts</SelectItem>
              <SelectItem value="story">📱 Stories</SelectItem>
              <SelectItem value="production">⚙️ Production</SelectItem>
              <SelectItem value="notepad">📝 Bloc-note</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterClient} onValueChange={setFilterClient}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les clients</SelectItem>
              {clients.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
              <SelectItem value="__none__">📁 Autres</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterMember} onValueChange={setFilterMember}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les membres</SelectItem>
              {team.map(m => (
                <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Dialog
            open={createOpen}
            onOpenChange={v => {
              setCreateOpen(v)
              if (!v) { setFormErrors({}); setNewTask({ title: '', description: '', status: 'todo', priority: 'medium', due_date: '', due_time: '', assigned_to: '', client_id: '', tags: '' }) }
            }}
          >
            <DialogTrigger asChild>
              <motion.button
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                className="btn-accent flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Nouvelle tâche
              </motion.button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader><DialogTitle>Créer une tâche</DialogTitle></DialogHeader>
              <div className="space-y-4 mt-1">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Titre <span className="text-red-500">*</span></label>
                  <Input
                    value={newTask.title}
                    onChange={e => { setNewTask(p => ({ ...p, title: e.target.value })); setFormErrors(p => ({ ...p, title: '' })) }}
                    placeholder="Titre de la tâche"
                    className={formErrors.title ? 'border-red-400' : ''}
                  />
                  {formErrors.title && <p className="text-xs text-red-500 mt-1">{formErrors.title}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Description <span className="text-red-500">*</span></label>
                  <Textarea
                    value={newTask.description}
                    onChange={e => { setNewTask(p => ({ ...p, description: e.target.value })); setFormErrors(p => ({ ...p, description: '' })) }}
                    rows={3} placeholder="Décrivez la tâche..."
                    className={formErrors.description ? 'border-red-400' : ''}
                  />
                  {formErrors.description && <p className="text-xs text-red-500 mt-1">{formErrors.description}</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Priorité <span className="text-red-500">*</span></label>
                    <Select value={newTask.priority} onValueChange={v => setNewTask(p => ({ ...p, priority: v as TaskPriority }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(PRIORITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Statut <span className="text-red-500">*</span></label>
                    <Select value={newTask.status} onValueChange={v => setNewTask(p => ({ ...p, status: v as TaskStatus }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Date d'échéance <span className="text-red-500">*</span></label>
                    <Input type="date" value={newTask.due_date}
                      onChange={e => { setNewTask(p => ({ ...p, due_date: e.target.value })); setFormErrors(p => ({ ...p, due_date: '' })) }}
                      className={formErrors.due_date ? 'border-red-400' : ''} />
                    {formErrors.due_date && <p className="text-xs text-red-500 mt-1">{formErrors.due_date}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>Heure <span className="text-red-500">*</span></label>
                    <Input type="time" value={newTask.due_time}
                      onChange={e => { setNewTask(p => ({ ...p, due_time: e.target.value })); setFormErrors(p => ({ ...p, due_time: '' })) }}
                      className={formErrors.due_time ? 'border-red-400' : ''} />
                    {formErrors.due_time && <p className="text-xs text-red-500 mt-1">{formErrors.due_time}</p>}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Assigner à <span className="text-red-500">*</span>
                    {role === 'ceo'      && <span className="text-xs ml-1" style={{ color: 'var(--text-muted)' }}>(toute l'équipe)</span>}
                    {role === 'manager'  && <span className="text-xs ml-1" style={{ color: 'var(--text-muted)' }}>(employés)</span>}
                    {role === 'employee' && <span className="text-xs ml-1" style={{ color: 'var(--text-muted)' }}>(vous-même)</span>}
                  </label>
                  <Select value={newTask.assigned_to || 'none'}
                    onValueChange={v => { setNewTask(p => ({ ...p, assigned_to: v === 'none' ? '' : v })); setFormErrors(p => ({ ...p, assigned_to: '' })) }}>
                    <SelectTrigger className={formErrors.assigned_to ? 'border-red-400' : ''}><SelectValue placeholder="Choisir un membre..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— Choisir —</SelectItem>
                      {assignableTeam.map(m => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.full_name}
                          {m.job_title && <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>· {JOB_TITLE_LABELS[m.job_title] || m.job_title}</span>}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {formErrors.assigned_to && <p className="text-xs text-red-500 mt-1">{formErrors.assigned_to}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Client
                    <span className="text-xs font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>(optionnel)</span>
                  </label>
                  <Select
                    value={newTask.client_id || '__none__'}
                    onValueChange={v => setNewTask(p => ({ ...p, client_id: v === '__none__' ? '' : v }))}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">📁 Autres (sans client)</SelectItem>
                      {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Tags <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>(séparés par virgule)</span>
                  </label>
                  <Input value={newTask.tags} onChange={e => setNewTask(p => ({ ...p, tags: e.target.value }))} placeholder="design, urgent, client-x..." />
                </div>
                <div className="flex gap-3 pt-1">
                  <Button onClick={createTask} className="flex-1">Créer la tâche</Button>
                  <Button variant="outline" onClick={() => setCreateOpen(false)}>Annuler</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </motion.div>

      {/* ── Corps principal : Kanban + Sidebar ── */}
      <div className="flex gap-5 items-start">

        {/* ── Kanban ── */}
        <div className="flex-1 min-w-0 overflow-x-auto">
          <DragDropContext onDragEnd={handleDragEnd}>
            <div className="flex gap-4 items-start" style={{ minWidth: 700 }}>
              {COLUMNS.map((col, ci) => (
                <motion.div
                  key={col.status}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: ci * 0.06, duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
                  className="flex-1 min-w-[220px] rounded-2xl p-3"
                  style={{ background: col.bg }}
                >
                  {/* En-tête colonne */}
                  <div className="flex items-center justify-between mb-3 px-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: col.accent }} />
                      <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {col.label}
                      </h3>
                    </div>
                    <span
                      className="text-xs font-bold px-2 py-0.5 rounded-full"
                      style={{ background: col.accent + '20', color: col.accent }}
                    >
                      {byStatus(col.status).length}
                    </span>
                  </div>

                  {/* Cartes droppable */}
                  <Droppable droppableId={col.status}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className="space-y-3 min-h-[60px] rounded-xl transition-colors duration-150"
                        style={{
                          background: snapshot.isDraggingOver ? col.accent + '18' : 'transparent',
                          padding: snapshot.isDraggingOver ? '4px' : '0',
                        }}
                      >
                        {byStatus(col.status).map((task, index) => (
                          <Draggable key={task.id} draggableId={task.id} index={index}>
                            {(prov, snap) => (
                              <div
                                ref={prov.innerRef}
                                {...prov.draggableProps}
                                {...prov.dragHandleProps}
                                style={{ ...prov.draggableProps.style }}
                              >
                                <TaskCard
                                  task={task}
                                  accent={col.accent}
                                  isDragging={snap.isDragging}
                                  onStatusChange={updateTaskStatus}
                                  onDelete={setDeleteTarget}
                                />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                        {byStatus(col.status).length === 0 && !snapshot.isDraggingOver && (
                          <div className="flex flex-col items-center justify-center py-8 opacity-40">
                            <CheckCircle2 className="h-8 w-8 mb-2" style={{ color: col.accent }} />
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Aucune tâche</p>
                          </div>
                        )}
                        {/* ── Pagination ── */}
                        {(() => {
                          const pages = totalPages(col.status)
                          if (pages <= 1) return null
                          const current = colPages[col.status] ?? 1
                          // Affiche max 5 numéros centrés sur la page courante
                          const range: number[] = []
                          const delta = 2
                          for (let i = Math.max(1, current - delta); i <= Math.min(pages, current + delta); i++) {
                            range.push(i)
                          }
                          return (
                            <div className="flex items-center justify-center gap-1 mt-2 pt-2"
                              style={{ borderTop: `1px solid ${col.accent}25` }}>
                              {/* Précédent */}
                              <button
                                onClick={() => goToPage(col.status, current - 1)}
                                disabled={current === 1}
                                className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold disabled:opacity-30 transition-colors"
                                style={{ color: col.accent, background: col.accent + '15' }}
                              >‹</button>

                              {/* Premier si hors range */}
                              {range[0] > 1 && (
                                <>
                                  <button onClick={() => goToPage(col.status, 1)}
                                    className="w-6 h-6 rounded-lg text-xs font-semibold transition-colors"
                                    style={{ color: col.accent, background: col.accent + '15' }}>1</button>
                                  {range[0] > 2 && <span className="text-xs" style={{ color: col.accent }}>…</span>}
                                </>
                              )}

                              {/* Pages visibles */}
                              {range.map(p => (
                                <button key={p} onClick={() => goToPage(col.status, p)}
                                  className="w-6 h-6 rounded-lg text-xs font-semibold transition-all"
                                  style={{
                                    background: p === current ? col.accent : col.accent + '15',
                                    color: p === current ? '#fff' : col.accent,
                                    fontWeight: p === current ? 700 : 500,
                                  }}
                                >{p}</button>
                              ))}

                              {/* Dernier si hors range */}
                              {range[range.length - 1] < pages && (
                                <>
                                  {range[range.length - 1] < pages - 1 && <span className="text-xs" style={{ color: col.accent }}>…</span>}
                                  <button onClick={() => goToPage(col.status, pages)}
                                    className="w-6 h-6 rounded-lg text-xs font-semibold transition-colors"
                                    style={{ color: col.accent, background: col.accent + '15' }}>{pages}</button>
                                </>
                              )}

                              {/* Suivant */}
                              <button
                                onClick={() => goToPage(col.status, current + 1)}
                                disabled={current === pages}
                                className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold disabled:opacity-30 transition-colors"
                                style={{ color: col.accent, background: col.accent + '15' }}
                              >›</button>
                            </div>
                          )
                        })()}
                      </div>
                    )}
                  </Droppable>
                </motion.div>
              ))}
            </div>
          </DragDropContext>
        </div>

        {/* ── Sidebar droite ── */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.25, duration: 0.4, ease: 'easeOut' }}
          className="w-64 shrink-0 space-y-4"
        >

          {/* Progression des tâches */}
          <div
            className="rounded-2xl p-4 space-y-4"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
          >
            <div className="flex items-center gap-2 mb-1">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--accent-light)' }}>
                <Activity className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              </div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Progression</h3>
            </div>

            {/* Par client */}
            {clientProgress.length > 0 ? (
              <div className="space-y-3.5">
                {clientProgress.map((c, i) => (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.07 + 0.3 }}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <div
                        className="w-5 h-5 rounded-md flex items-center justify-center text-white text-xs font-bold shrink-0"
                        style={{ background: c.color || 'var(--accent)' }}
                      >
                        {c.name[0].toUpperCase()}
                      </div>
                      <span className="text-xs font-semibold truncate flex-1" style={{ color: 'var(--text-primary)' }}>{c.name}</span>
                      <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-secondary)' }}>{c.done}/{c.total}</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: c.total === 0 ? '0%' : `${(c.done / c.total) * 100}%` }}
                        transition={{ delay: i * 0.07 + 0.5, duration: 0.6, ease: 'easeOut' }}
                        className="h-full rounded-full"
                        style={{ background: c.color || 'var(--accent)' }}
                      />
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              /* Fallback : par priorité */
              <div className="space-y-3.5">
                {prioProgress.map((x, i) => (
                  <motion.div key={x.p} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 + 0.3 }}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{PRIORITY_LABELS[x.p]}</span>
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>{x.done}/{x.total}</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-elevated)' }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: x.total === 0 ? '0%' : `${(x.done / x.total) * 100}%` }}
                        transition={{ delay: i * 0.07 + 0.5, duration: 0.6, ease: 'easeOut' }}
                        className="h-full rounded-full"
                        style={{ background: PCOLORS[x.p] }}
                      />
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {/* Récap global */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { label: 'Terminées', count: tasks.filter(t => t.status === 'done').length,        color: '#10b981' },
                { label: 'En cours',  count: tasks.filter(t => t.status === 'in_progress').length, color: '#4f6ef7' },
                { label: 'En retard', count: tasks.filter(t => t.status === 'overdue').length,     color: '#ef4444' },
                { label: 'À faire',   count: tasks.filter(t => t.status === 'todo').length,        color: '#94a3b8' },
              ].map(s => (
                <div key={s.label} className="rounded-xl p-2.5 text-center" style={{ background: s.color + '12' }}>
                  <p className="text-lg font-bold" style={{ color: s.color }}>{s.count}</p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Activité récente */}
          <div
            className="rounded-2xl p-4"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: '#a78bfa18' }}>
                <Activity className="h-3.5 w-3.5" style={{ color: '#a78bfa' }} />
              </div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Ajouts récents</h3>
            </div>
            <div className="space-y-3">
              {recentTasks.length === 0 ? (
                <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>Aucune tâche</p>
              ) : recentTasks.map((t, i) => {
                const tag = PTAG[t.priority] || PTAG.medium
                return (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 + 0.3 }}
                    className="flex items-start gap-2.5"
                  >
                    {/* Dot coloré selon priorité */}
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                      style={{ background: tag.bg }}
                    >
                      <span className="text-white text-xs font-bold">
                        {t.assigned_user ? getInitials(t.assigned_user.full_name) : '?'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
                        <TruncatedText text={t.title} maxChars={45} label="Titre de la tâche" />
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {t.client?.name && <span className="mr-1">{t.client.name} · </span>}
                        {relativeTime(t.created_at)}
                      </p>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>

        </motion.div>
      </div>

      {/* ── Dialog suppression ── */}
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />Supprimer la tâche
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-1">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Voulez-vous vraiment supprimer{' '}
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>«&nbsp;{deleteTarget?.title}&nbsp;»</span> ?
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>La tâche sera retirée du calendrier et des notifications associées.</p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setDeleteTarget(null)} disabled={deleting}>Annuler</Button>
              <Button variant="destructive" className="flex-1" onClick={deleteTask} disabled={deleting}>
                {deleting ? 'Suppression...' : 'Supprimer'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
