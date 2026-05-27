'use client'
import { useEffect, useState, useRef } from 'react'
import {
  collection, query, orderBy, where, onSnapshot,
  addDoc, getDocs, serverTimestamp, doc, getDoc, deleteDoc, writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { NoteSession, Note } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { formatDateTime, parseSmartNote, SmartTask, getInitials } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Plus, FileText, Send, Sparkles, Calendar, Trash2, Clock, FileDown, Mic } from 'lucide-react'
import { toast } from 'sonner'
import { VoiceRecorder, VoiceRecorderResult } from '@/components/notepad/VoiceRecorder'

// ── Icône + libellé par type de tâche détectée ────────────────────────────
const TYPE_CFG = {
  task:     { emoji: '✅', label: 'Tâche',    color: '#4f6ef7' },
  meeting:  { emoji: '👥', label: 'Réunion',  color: '#7c3aed' },
  reminder: { emoji: '🔔', label: 'Rappel',   color: '#f59e0b' },
  deadline: { emoji: '⚠️', label: 'Deadline', color: '#ef4444' },
} as const

const PRIO_CFG = {
  urgent: { label: 'Urgent',  bg: '#fee2e2', color: '#991b1b' },
  high:   { label: 'Haute',   bg: '#fff7ed', color: '#c2410c' },
  medium: { label: 'Moyenne', bg: '#eff6ff', color: '#1d4ed8' },
  low:    { label: 'Basse',   bg: '#f0fdf4', color: '#166534' },
} as const

export default function NotepadPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [sessions,       setSessions]       = useState<NoteSession[]>([])
  const [activeSession,  setActiveSession]  = useState<NoteSession | null>(null)
  const [notes,          setNotes]          = useState<Note[]>([])
  const [newNote,        setNewNote]        = useState('')
  const [creating,       setCreating]       = useState(false)
  const [newTitle,       setNewTitle]       = useState('')
  const [createOpen,     setCreateOpen]     = useState(false)
  const [detectedTasks,  setDetectedTasks]  = useState<SmartTask[]>([])
  const [converting,     setConverting]     = useState(false)
  const [deleteTarget,   setDeleteTarget]   = useState<NoteSession | null>(null)
  const [deleting,       setDeleting]       = useState(false)
  const [exporting,         setExporting]         = useState(false)
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false)
  const [savingVoice,       setSavingVoice]       = useState(false)
  const notesEndRef = useRef<HTMLDivElement>(null)
  const unsubRef    = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    loadSessions()
  }, [authLoading])
  useEffect(() => { notesEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [notes])
  useEffect(() => () => { unsubRef.current?.() }, [])

  async function loadSessions() {
    if (!agencyId) return
    const snap = await getDocs(query(
      collection(db, COLLECTIONS.NOTE_SESSIONS),
      where('agency_id', '==', agencyId),
    ))
    const sessions = snap.docs
      .map(d => convertDoc<NoteSession>(d.id, d.data()))
      .sort((a, b) => {
        const da = a.date ? new Date(a.date).getTime() : 0
        const db2 = b.date ? new Date(b.date).getTime() : 0
        return db2 - da
      })
    setSessions(sessions)
  }

  async function openSession(session: NoteSession) {
    setActiveSession(session)
    setNotes([])
    setDetectedTasks([])
    unsubRef.current?.()

    const notesRef = collection(db, COLLECTIONS.NOTE_SESSIONS, session.id, COLLECTIONS.NOTES)
    const q = query(notesRef, orderBy('created_at', 'asc'))

    unsubRef.current = onSnapshot(q, async (snap) => {
      const updated: Note[] = []
      for (const d of snap.docs) {
        const data = d.data()
        let userInfo = data.user
        if (!userInfo && data.created_by) {
          const userDoc = await getDoc(doc(db, COLLECTIONS.USERS, data.created_by))
          if (userDoc.exists()) {
            userInfo = { full_name: userDoc.data().full_name, avatar_url: userDoc.data().avatar_url }
          }
        }
        updated.push(convertDoc<Note>(d.id, { ...data, user: userInfo }))
      }
      setNotes(updated)
    }, () => {
      unsubRef.current?.()
      unsubRef.current = null
    })
  }

  async function sendNote() {
    if (!newNote.trim() || !activeSession || !user) return
    setCreating(true)
    const content = newNote.trim()

    await addDoc(
      collection(db, COLLECTIONS.NOTE_SESSIONS, activeSession.id, COLLECTIONS.NOTES),
      {
        content,
        created_by: user.id,
        user: { full_name: user.full_name, avatar_url: user.avatar_url || null },
        created_at: serverTimestamp(),
      }
    )
    setCreating(false)
    setNewNote('')

    // ── Détection intelligente ──
    const parsed = parseSmartNote(content)
    if (parsed.length > 0) setDetectedTasks(parsed)
  }

  async function convertToTasks() {
    if (!user || !activeSession || detectedTasks.length === 0) return
    setConverting(true)
    let created = 0
    try {
      for (const item of detectedTasks) {
        // Calendrier type mapping
        const calType = item.type === 'meeting' ? 'meeting' : 'task'

        // ── Tâche ──
        await addDoc(collection(db, COLLECTIONS.TASKS), {
          title:           item.title,
          description:     `Détecté depuis le bloc-note "${activeSession.title}"`,
          status:          'todo',
          priority:        item.priority,
          due_date:        item.due_date || null,
          due_time:        item.due_time || null,
          assigned_to:     user.id,
          assigned_user:   { full_name: user.full_name, avatar_url: user.avatar_url || null },
          task_source:     'notepad',
          note_session_id: activeSession.id,
          agency_id:       agencyId,
          created_by:      user.id,
          alarm_sent:      false,
          reminders_sent:  [],
          created_at:      serverTimestamp(),
          updated_at:      serverTimestamp(),
        })

        // ── Événement calendrier (si date disponible) ──
        if (item.due_date) {
          await addDoc(collection(db, COLLECTIONS.EVENTS), {
            title:       item.title,
            start:       item.due_date,
            start_time:  item.due_time || null,
            all_day:     !item.due_time,
            type:        calType,
            agency_id:   agencyId,
            created_by:  user.id,
            created_at:  serverTimestamp(),
          })
        }
        created++
      }
      toast.success(`${created} tâche${created > 1 ? 's' : ''} + événement${created > 1 ? 's' : ''} créé${created > 1 ? 's' : ''} ✅`)
    } catch {
      toast.error('Erreur lors de la création des tâches')
    } finally {
      setConverting(false)
      setDetectedTasks([])
    }
  }

  async function createSession() {
    if (!newTitle.trim() || !user) return
    const docRef = await addDoc(collection(db, COLLECTIONS.NOTE_SESSIONS), {
      title: newTitle,
      date: serverTimestamp(),
      agency_id: agencyId,
      created_by: user.id,
    })
    const newSession: NoteSession = { id: docRef.id, title: newTitle, date: new Date().toISOString(), created_by: user.id }
    setSessions(prev => [newSession, ...prev])
    setCreateOpen(false)
    setNewTitle('')
    openSession(newSession)
    toast.success('Session créée')
  }

  async function deleteSession(session: NoteSession) {
    setDeleting(true)
    try {
      const notesSnap = await getDocs(collection(db, COLLECTIONS.NOTE_SESSIONS, session.id, COLLECTIONS.NOTES))
      if (notesSnap.docs.length > 0) {
        const batch = writeBatch(db)
        notesSnap.docs.forEach(d => batch.delete(d.ref))
        await batch.commit()
      }
      await deleteDoc(doc(db, COLLECTIONS.NOTE_SESSIONS, session.id))
      setSessions(prev => prev.filter(s => s.id !== session.id))
      if (activeSession?.id === session.id) {
        setActiveSession(null)
        setNotes([])
        unsubRef.current?.()
      }
      toast.success('Session supprimée')
    } catch {
      toast.error('Erreur lors de la suppression')
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  async function exportPDF() {
    if (!activeSession || notes.length === 0) {
      toast.error('Aucune note à exporter')
      return
    }
    setExporting(true)
    try {
      const [{ pdf }, { MeetingReportDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/components/pdf/MeetingReportDocument'),
      ])
      const blob = await pdf(
        // @ts-ignore — JSX in dynamic import
        <MeetingReportDocument
          session={activeSession}
          notes={notes}
          detectedTasks={detectedTasks}
          creatorName={user?.full_name}
        />
      ).toBlob()
      const url  = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href     = url
      link.download = `rapport-reunion-${activeSession.title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Rapport exporté ✅')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de l\'export PDF')
    } finally {
      setExporting(false)
    }
  }

  async function handleVoiceValidate(result: VoiceRecorderResult) {
    if (!activeSession || !user) return
    setSavingVoice(true)
    try {
      const notesRef = collection(db, COLLECTIONS.NOTE_SESSIONS, activeSession.id, COLLECTIONS.NOTES)

      // 1. Post the full transcript as a note
      if (result.transcript.trim()) {
        await addDoc(notesRef, {
          content:    `🎙️ Transcription de la réunion :\n\n${result.transcript}`,
          created_by: user.id,
          user:       { full_name: user.full_name, avatar_url: user.avatar_url || null },
          created_at: serverTimestamp(),
        })
      }

      // 2. Post the analysis summary as a structured note
      const { analysis } = result
      const summaryLines: string[] = ['📋 Synthèse automatique :']
      if (analysis.summary)                       summaryLines.push(`\n${analysis.summary}`)
      if (analysis.keyPoints.length > 0)          summaryLines.push(`\n🔑 Points clés :\n${analysis.keyPoints.map(p => `• ${p}`).join('\n')}`)
      if (analysis.decisions.length > 0)          summaryLines.push(`\n✅ Décisions :\n${analysis.decisions.map(d => `• ${d}`).join('\n')}`)
      if (analysis.actions.length > 0)            summaryLines.push(`\n⚡ Actions :\n${analysis.actions.map(a => `• ${a}`).join('\n')}`)
      if (analysis.nextSteps.length > 0)          summaryLines.push(`\n➡️ Étapes suivantes :\n${analysis.nextSteps.map(s => `• ${s}`).join('\n')}`)

      await addDoc(notesRef, {
        content:    summaryLines.join(''),
        created_by: user.id,
        user:       { full_name: user.full_name, avatar_url: user.avatar_url || null },
        created_at: serverTimestamp(),
      })

      // 3. Create tasks + calendar events for selected tasks
      let createdCount = 0
      for (const item of result.selectedTasks) {
        const calType = item.type === 'meeting' ? 'meeting' : 'task'

        await addDoc(collection(db, COLLECTIONS.TASKS), {
          title:           item.title,
          description:     `Détecté depuis l'enregistrement vocal "${activeSession.title}"`,
          status:          'todo',
          priority:        item.priority,
          due_date:        item.due_date || null,
          due_time:        item.due_time || null,
          assigned_to:     user.id,
          assigned_user:   { full_name: user.full_name, avatar_url: user.avatar_url || null },
          task_source:     'notepad',
          note_session_id: activeSession.id,
          agency_id:       agencyId,
          created_by:      user.id,
          alarm_sent:      false,
          reminders_sent:  [],
          created_at:      serverTimestamp(),
          updated_at:      serverTimestamp(),
        })

        if (item.due_date) {
          await addDoc(collection(db, COLLECTIONS.EVENTS), {
            title:      item.title,
            start:      item.due_date,
            start_time: item.due_time || null,
            all_day:    !item.due_time,
            type:       calType,
            agency_id:  agencyId,
            created_by: user.id,
            created_at: serverTimestamp(),
          })
        }
        createdCount++
      }

      setShowVoiceRecorder(false)
      toast.success(
        createdCount > 0
          ? `Synthèse enregistrée · ${createdCount} tâche${createdCount > 1 ? 's' : ''} créée${createdCount > 1 ? 's' : ''} ✅`
          : 'Synthèse enregistrée dans les notes ✅'
      )
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de l\'enregistrement de la synthèse')
    } finally {
      setSavingVoice(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Bloc-note collaboratif</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Notes en temps réel • Détection automatique de tâches</p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Nouvelle session</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Nouvelle session de notes</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <Input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Réunion hebdo, Brainstorm client XYZ..."
                onKeyDown={e => e.key === 'Enter' && createSession()}
                autoFocus
              />
              <div className="flex gap-3">
                <Button onClick={createSession} className="flex-1">Créer</Button>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>Annuler</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6" style={{ height: 'calc(100vh - 200px)' }}>
        {/* Sessions list */}
        <div className="xl:col-span-1 space-y-2 overflow-y-auto">
          <h2 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>Sessions</h2>
          {sessions.length === 0 && (
            <p className="text-sm text-center py-8" style={{ color: 'var(--text-muted)' }}>Créez une session !</p>
          )}
          {sessions.map(s => (
            <div key={s.id} className="group relative">
              <button
                onClick={() => openSession(s)}
                className={`w-full text-left px-4 py-3 rounded-xl border transition-colors pr-10 ${
                  activeSession?.id === s.id
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 bg-white hover:border-gray-300 text-gray-700'
                }`}
              >
                <div className="flex items-start gap-2">
                  <FileText className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{s.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(s.date)}</p>
                  </div>
                </div>
              </button>
              <button
                onClick={e => { e.stopPropagation(); setDeleteTarget(s) }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
                title="Supprimer la session"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Notepad */}
        <div className="xl:col-span-3 flex flex-col">
          {!activeSession ? (
            <div
              className="flex-1 flex items-center justify-center rounded-xl border"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-center">
                <FileText className="h-12 w-12 mx-auto mb-3" style={{ color: 'var(--text-muted)' }} />
                <p className="font-medium" style={{ color: 'var(--text-secondary)' }}>Sélectionnez une session</p>
                <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>ou créez-en une nouvelle</p>
              </div>
            </div>
          ) : (
            <div
              className="flex-1 flex flex-col rounded-xl border overflow-hidden"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Header */}
              <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h2 className="font-semibold" style={{ color: 'var(--text-primary)' }}>{activeSession.title}</h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{formatDateTime(activeSession.date)}</p>
                </div>
                <div className="flex items-center gap-3">
                  {/* Voice recorder button */}
                  <button
                    onClick={() => setShowVoiceRecorder(true)}
                    disabled={savingVoice}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-red-50 text-red-600 hover:bg-red-100"
                    title="Enregistrer une réunion vocale"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Enregistrer
                  </button>
                  {/* PDF export button */}
                  <button
                    onClick={exportPDF}
                    disabled={exporting || notes.length === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}
                    title="Exporter le rapport de réunion en PDF"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    {exporting ? 'Export…' : 'Exporter PDF'}
                  </button>
                  <div className="flex items-center gap-2 bg-green-50 text-green-700 px-3 py-1.5 rounded-full text-xs font-medium">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    Temps réel actif
                  </div>
                </div>
              </div>

              {/* ── Smart detection banner ── */}
              {detectedTasks.length > 0 && (
                <div className="mx-4 mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-start gap-3">
                    <Sparkles className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-amber-800">
                        {detectedTasks.length} élément{detectedTasks.length > 1 ? 's' : ''} détecté{detectedTasks.length > 1 ? 's' : ''}
                      </p>
                      <div className="mt-2 space-y-2">
                        {detectedTasks.map((t, i) => {
                          const tc   = TYPE_CFG[t.type]
                          const pc   = PRIO_CFG[t.priority]
                          return (
                            <div key={i} className="flex items-start gap-2 flex-wrap">
                              {/* Type badge */}
                              <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md bg-white border border-amber-200 text-amber-800 shrink-0">
                                {tc.emoji} {tc.label}
                              </span>
                              {/* Title */}
                              <span className="text-xs font-medium text-amber-900">{t.title}</span>
                              {/* Date */}
                              {t.due_date && (
                                <span className="flex items-center gap-1 text-xs text-amber-700">
                                  <Calendar className="h-3 w-3" />{t.due_date}
                                </span>
                              )}
                              {/* Heure */}
                              {t.due_time && (
                                <span className="flex items-center gap-1 text-xs text-amber-700">
                                  <Clock className="h-3 w-3" />{t.due_time}
                                </span>
                              )}
                              {/* Priorité */}
                              <span
                                className="text-xs font-medium px-1.5 py-0.5 rounded-full"
                                style={{ background: pc.bg, color: pc.color }}
                              >
                                {pc.label}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                      <div className="flex gap-2 mt-3">
                        <Button
                          size="sm"
                          onClick={convertToTasks}
                          disabled={converting}
                          className="text-xs bg-amber-600 hover:bg-amber-700 text-white"
                        >
                          {converting ? 'Création...' : '✅ Créer tâches + calendrier'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetectedTasks([])}
                          className="text-xs text-amber-700"
                        >
                          Ignorer
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Notes feed */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {notes.length === 0 && (
                  <div className="text-center py-12" style={{ color: 'var(--text-muted)' }}>
                    <p className="text-sm">Soyez le premier à écrire</p>
                    <div className="mt-3 text-xs space-y-1" style={{ color: 'var(--text-muted)' }}>
                      <p>💡 Exemples de détection automatique :</p>
                      <p className="font-mono text-xs bg-gray-100 rounded px-2 py-1 inline-block">Réunion client lundi à 14h</p>
                      <p className="font-mono text-xs bg-gray-100 rounded px-2 py-1 inline-block">Rappel : envoyer devis demain</p>
                      <p className="font-mono text-xs bg-gray-100 rounded px-2 py-1 inline-block">Deadline dossier à rendre 25/06</p>
                      <p className="font-mono text-xs bg-gray-100 rounded px-2 py-1 inline-block">- Préparer présentation dans 3 jours</p>
                    </div>
                  </div>
                )}
                {notes.map(note => (
                  <div key={note.id} className={`flex gap-3 ${note.created_by === user?.id ? 'flex-row-reverse' : ''}`}>
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={note.user?.avatar_url} />
                      <AvatarFallback className="text-xs">{getInitials(note.user?.full_name || 'U')}</AvatarFallback>
                    </Avatar>
                    <div className={`max-w-[75%] flex flex-col gap-1 ${note.created_by === user?.id ? 'items-end' : 'items-start'}`}>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {note.user?.full_name} • {note.created_at ? formatDateTime(note.created_at) : ''}
                      </span>
                      <div
                        className={`px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                          note.created_by === user?.id
                            ? 'bg-blue-600 text-white rounded-tr-sm'
                            : 'rounded-tl-sm'
                        }`}
                        style={note.created_by !== user?.id ? { background: 'var(--bg-elevated)', color: 'var(--text-primary)' } : {}}
                      >
                        {note.content}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={notesEndRef} />
              </div>

              {/* ── Zone de saisie — Enter = nouvelle ligne, bouton = envoi ── */}
              <div className="px-4 pb-4 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div
                  className="rounded-xl border p-3"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <Textarea
                    value={newNote}
                    onChange={e => setNewNote(e.target.value)}
                    onKeyDown={e => {
                      // Enter seul = nouvelle ligne (comportement natif, ne rien faire)
                      // Empêcher toute soumission accidentelle
                      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                        // Laisser le textarea gérer la nouvelle ligne
                        return
                      }
                    }}
                    placeholder={`Écrivez vos notes...\n\nExemples : "Réunion client lundi à 14h", "Rappel : envoyer devis demain", "Deadline dossier 25/06"`}
                    className="border-0 bg-transparent resize-none focus:ring-0 p-0 text-sm"
                    rows={4}
                  />
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Appuyez sur <kbd className="px-1.5 py-0.5 rounded text-xs border font-mono" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>Entrée</kbd> pour aller à la ligne
                    </p>
                    <Button
                      size="sm"
                      onClick={sendNote}
                      disabled={creating || !newNote.trim()}
                    >
                      <Send className="h-3 w-3 mr-1.5" />Envoyer
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Voice recorder overlay ── */}
      {showVoiceRecorder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-2xl">
            <VoiceRecorder
              onValidate={handleVoiceValidate}
              onClose={() => setShowVoiceRecorder(false)}
            />
          </div>
        </div>
      )}

      {/* ── Dialog confirmation suppression ── */}
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />Supprimer la session
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-1">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Voulez-vous vraiment supprimer la session{' '}
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>«&nbsp;{deleteTarget?.title}&nbsp;»</span> ?
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Toutes les notes de cette session seront définitivement perdues.</p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setDeleteTarget(null)} disabled={deleting}>Annuler</Button>
              <Button variant="destructive" className="flex-1" onClick={() => deleteTarget && deleteSession(deleteTarget)} disabled={deleting}>
                {deleting ? 'Suppression...' : 'Supprimer'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
