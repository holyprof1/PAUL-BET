'use client'
import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import {
  collection, query, getDocs, updateDoc, doc,
  getDoc, where, addDoc, serverTimestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { Client, ProductionPost } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowLeft, ChevronLeft, ChevronRight, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import Link from 'next/link'
import { FORMAT_LABELS, cn } from '@/lib/utils'
import { toast } from 'sonner'
import { notifyAgency } from '@/lib/notifyAgency'

const MONTH_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']

const FORMAT_COLORS: Record<string, string> = {
  reel: '#10b981', visuel: '#3b82f6', carrousel: '#ec4899', photo: '#f59e0b',
}
const PROD_STATUS_CLASS: Record<string, string> = {
  en_cours:  'bg-blue-50  text-blue-700  border-blue-200',
  en_retard: 'bg-red-50   text-red-700   border-red-200',
  termine:   'bg-green-50 text-green-700 border-green-200',
}
const VALID_STATUS_CLASS: Record<string, string> = {
  en_cours: 'bg-gray-50   text-gray-600  border-gray-200',
  valide:   'bg-green-50  text-green-700 border-green-200',
  rejete:   'bg-red-50    text-red-700   border-red-200',
}

function currentYearMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export default function ProductionCalendarPage() {
  const { clientId } = useParams<{ clientId: string }>()
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [client,       setClient]       = useState<Client | null>(null)
  const [posts,        setPosts]        = useState<ProductionPost[]>([])
  const [team,         setTeam]         = useState<{ id: string; full_name: string }[]>([])
  const [loading,      setLoading]      = useState(true)
  const [currentMonth, setCurrentMonth] = useState(currentYearMonth)
  const today = new Date().toISOString().split('T')[0]

  useEffect(() => {
    if (authLoading) return   // attendre que Firebase Auth soit prêt
    if (!user) return         // AppLayout redirige vers /login
    loadData()
  }, [clientId, currentMonth, authLoading])

  async function loadData() {
    setLoading(true)
    const [clientDoc, postsSnap, teamSnap] = await Promise.all([
      getDoc(doc(db, COLLECTIONS.CLIENTS, clientId)),
      getDocs(query(
        collection(db, COLLECTIONS.PRODUCTION_POSTS),
        where('client_id', '==', clientId),
        where('month', '==', currentMonth),
      )),
      getDocs(agencyId ? query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)) : collection(db, COLLECTIONS.USERS)),
    ])
    if (clientDoc.exists()) setClient(convertDoc<Client>(clientDoc.id, clientDoc.data()))
    setPosts(
      postsSnap.docs
        .map(d => convertDoc<ProductionPost>(d.id, d.data()))
        .sort((a, b) => a.post_number - b.post_number)
    )
    setTeam(
      teamSnap.docs
        .map(d => ({ id: d.id, full_name: d.data().full_name }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
    )
    setLoading(false)
  }

  function shiftMonth(delta: number) {
    const [y, m] = currentMonth.split('-').map(Number)
    const d = new Date(y, m - 1 + delta)
    setCurrentMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  // Mise à jour d'un champ simple
  const updateField = useCallback(async (postId: string, field: string, value: string | null) => {
    await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, postId), { [field]: value })
    // Notify on key status changes
    if (field === 'production_status' && value === 'termine' && agencyId && user) {
      const post = posts.find(p => p.id === postId)
      notifyAgency(agencyId, {
        type: 'activity',
        title: '✅ Post de production terminé',
        message: `"${post?.title || 'Post'}" a été marqué comme terminé${client ? ` — ${client.name}` : ''}`,
        link: `/clients/${clientId}/production`,
        actor_name: user.full_name,
        actor_uid: user.id,
      })
    }
    if (field === 'validation_status' && value === 'valide' && agencyId && user) {
      const post = posts.find(p => p.id === postId)
      notifyAgency(agencyId, {
        type: 'activity',
        title: '✅ Post validé',
        message: `"${post?.title || 'Post'}" a été validé${client ? ` — ${client.name}` : ''}`,
        link: `/clients/${clientId}/production`,
        actor_name: user.full_name,
        actor_uid: user.id,
      })
    }
    setPosts(prev => {
      const updated = prev.map(p => p.id === postId ? { ...p, [field]: value } : p)
      // ── Sync tâche liée selon le statut ──────────────────────────────────
      const post = prev.find(p => p.id === postId)
      if (post?.task_id) {
        let taskStatus: string | null = null
        if (field === 'production_status') {
          if (value === 'en_cours')  taskStatus = 'in_progress'
          if (value === 'en_retard') taskStatus = 'overdue'
          if (value === 'termine')   taskStatus = 'done'
        } else if (field === 'validation_status') {
          if (value === 'rejete')    taskStatus = 'in_progress'   // rejeté → retour en cours
          if (value === 'en_cours')  taskStatus = 'in_progress'   // en validation → en cours
          if (value === 'valide')    taskStatus = 'done'           // validé → terminé
        }
        if (taskStatus) {
          updateDoc(doc(db, COLLECTIONS.TASKS, post.task_id), {
            status: taskStatus,
            updated_at: serverTimestamp(),
          }).catch(() => null)
        }
      }
      return updated
    })
  }, [])

  // Mise à jour responsable (avec nom dénormalisé)
  async function updateResponsable(postId: string, role: 'prod' | 'post_prod', userId: string) {
    const member = team.find(m => m.id === userId)
    const isNone = userId === 'none'
    if (role === 'prod') {
      const firestoreUpdate = { responsible_prod: isNone ? null : userId, responsible_prod_user: isNone ? null : { full_name: member?.full_name ?? '' } }
      await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, postId), firestoreUpdate)
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        responsible_prod: isNone ? undefined : userId,
        responsible_prod_user: isNone ? undefined : { full_name: member?.full_name ?? '' },
      } : p))
    } else {
      const firestoreUpdate = { responsible_post_prod: isNone ? null : userId, responsible_post_prod_user: isNone ? null : { full_name: member?.full_name ?? '' } }
      await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, postId), firestoreUpdate)
      setPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        responsible_post_prod: isNone ? undefined : userId,
        responsible_post_prod_user: isNone ? undefined : { full_name: member?.full_name ?? '' },
      } : p))
    }
  }

  // Deadline → crée ou met à jour la tâche + l'événement dans le calendrier global
  async function onDeadlineSet(post: ProductionPost, deadline: string) {
    if (!deadline) return
    await updateField(post.id, 'deadline', deadline)

    const eventTitle = `⚙️ Deadline: ${post.title}`

    if (post.task_id) {
      // ── Tâche existante : mettre à jour la date ──
      await updateDoc(doc(db, COLLECTIONS.TASKS, post.task_id), {
        due_date: deadline, updated_at: serverTimestamp(),
      })
      // ── Événement existant : mettre à jour si on a l'ID ──
      if (post.delivery_event_id) {
        await updateDoc(doc(db, COLLECTIONS.EVENTS, post.delivery_event_id), {
          title: eventTitle, start: deadline,
        })
      }
      toast.success('Deadline mise à jour dans le calendrier ✅')
    } else {
      // ── Création nouvelle tâche + événement ──
      const responsibleMember = team.find(m => m.id === post.responsible_prod)
      const taskRef = await addDoc(collection(db, COLLECTIONS.TASKS), {
        title: `⚙️ Prod: ${post.title}`,
        description: `Production post #${post.post_number} — ${client?.name}`,
        status: 'todo',
        priority: 'high',
        due_date: deadline,
        assigned_to: post.responsible_prod || null,
        assigned_user: responsibleMember ? { full_name: responsibleMember.full_name } : null,
        client_id: clientId,
        client: client ? { name: client.name } : null,
        created_by: user!.id,
        tags: ['production', 'auto'],
        task_source: 'production',
        alarm_sent: false,
        agency_id: agencyId,
        production_post_id: post.id,       // lien pour suppression en cascade
        editorial_post_id:  post.editorial_post_id, // lien remontant
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      })
      // Événement dans le calendrier global
      const evRef = await addDoc(collection(db, COLLECTIONS.EVENTS), {
        title: eventTitle,
        start: deadline, all_day: true, type: 'delivery',
        client_id: clientId,
        production_post_id: post.id,
        agency_id: agencyId,
        created_by: user!.id,
        created_at: serverTimestamp(),
      })
      // Stocker task_id + delivery_event_id sur le post de production
      await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, post.id), {
        task_id: taskRef.id,
        delivery_event_id: evRef.id,
      })
      setPosts(prev => prev.map(p =>
        p.id === post.id ? { ...p, task_id: taskRef.id, delivery_event_id: evRef.id, deadline } : p
      ))
      toast.success('Tâche + événement auto-créés dans le calendrier ✅')
      if (agencyId && user) {
        notifyAgency(agencyId, {
          type: 'activity',
          title: '⚙️ Deadline de production définie',
          message: `Deadline fixée au ${deadline} pour "${post.title}"${client ? ` — ${client.name}` : ''}`,
          link: `/clients/${clientId}/production`,
          actor_name: user.full_name,
          actor_uid: user.id,
        })
      }
    }
  }

  const [y, m] = currentMonth.split('-').map(Number)
  const monthLabel = `${MONTH_FR[m - 1]} ${y}`
  const done = posts.filter(p => p.production_status === 'termine').length
  const late = posts.filter(p => p.deadline && p.deadline < today && p.production_status !== 'termine').length

  return (
    <div className="space-y-6">

        {/* ── Header ── */}
        <div className="flex items-center gap-4 flex-wrap">
          <Link href="/clients"><Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button></Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-lg"
              style={{ backgroundColor: client?.color || '#3b82f6' }}>
              {client?.name[0].toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{client?.name}</h1>
              <p className="text-gray-500 text-sm">Calendrier de production</p>
            </div>
          </div>
          <div className="ml-auto">
            <Link href={`/clients/${clientId}`}>
              <Button variant="outline">Calendrier éditorial</Button>
            </Link>
          </div>
        </div>

        {/* ── Navigation mois + stats ── */}
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="font-semibold text-gray-900 min-w-[140px] text-center">{monthLabel}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {posts.length > 0 && (
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-36 h-2.5 bg-gray-200 rounded-full overflow-hidden">
                  <div className="h-full bg-green-500 rounded-full transition-all"
                    style={{ width: `${(done / posts.length) * 100}%` }} />
                </div>
                <span className="text-sm text-gray-500">{done}/{posts.length} terminés</span>
              </div>
              {late > 0 && (
                <span className="flex items-center gap-1 text-sm text-red-600 font-medium">
                  <AlertTriangle className="h-4 w-4" />{late} en retard
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── Légende ── */}
        <div className="flex items-center gap-6 text-xs text-gray-500 bg-white border border-gray-200 rounded-xl px-4 py-3 flex-wrap">
          <span className="font-medium text-gray-700">Statut prod :</span>
          <span className="flex items-center gap-1.5"><Clock className="h-3 w-3 text-blue-500" />En cours</span>
          <span className="flex items-center gap-1.5"><AlertTriangle className="h-3 w-3 text-red-500" />En retard</span>
          <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3 w-3 text-green-500" />Terminé</span>
          <span className="ml-4 text-gray-400">Les deadlines créent automatiquement une tâche dans le calendrier général.</span>
        </div>

        {/* ── Contenu ── */}
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 text-center py-20">
            <p className="text-gray-400 text-lg mb-2">Aucun post de production pour {monthLabel}</p>
            <p className="text-gray-400 text-sm mb-6">
              Les posts se génèrent automatiquement quand vous créez des posts dans le calendrier éditorial.
            </p>
            <Link href={`/clients/${clientId}`}>
              <Button>Aller au calendrier éditorial</Button>
            </Link>
          </div>
        ) : (
          <div className="-mx-6 bg-white border-y border-gray-200 overflow-x-auto shadow-sm">
            <table className="w-full min-w-[1350px]">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left">
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-8">N°</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Titre</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-20">Format</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Jour de prod.</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Resp. Prod</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Resp. Post-prod</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Deadline + heure</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Statut prod.</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Validation</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-40">Commentaire</th>
                  <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-24">Jour post</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {posts.map(post => {
                  const isLate = post.deadline && post.deadline < today && post.production_status !== 'termine'
                  return (
                    <tr key={post.id} className={cn('align-middle', isLate ? 'bg-red-50' : 'hover:bg-gray-50')}>

                      {/* N° */}
                      <td className="px-3 py-2.5 text-sm font-bold text-gray-700">#{post.post_number}</td>

                      {/* Titre */}
                      <td className="px-3 py-2.5">
                        <p className="text-sm font-medium text-gray-900 truncate max-w-[170px]" title={post.title}>
                          {post.title}
                        </p>
                        {isLate && (
                          <p className="text-xs text-red-600 flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="h-3 w-3" />En retard
                          </p>
                        )}
                        {post.task_id && (
                          <p className="text-xs text-green-600 mt-0.5">✓ Tâche liée</p>
                        )}
                      </td>

                      {/* Format */}
                      <td className="px-3 py-2.5">
                        <span className="text-xs font-semibold px-2 py-1 rounded-full"
                          style={{ backgroundColor: FORMAT_COLORS[post.format] + '20', color: FORMAT_COLORS[post.format] }}>
                          {FORMAT_LABELS[post.format]}
                        </span>
                      </td>

                      {/* Jour de production */}
                      <td className="px-3 py-2.5">
                        <Input
                          key={`prod-day-${post.id}`}
                          type="date"
                          className="h-7 text-xs w-36"
                          defaultValue={post.production_day || ''}
                          onBlur={e => {
                            const val = e.target.value || null
                            if (val !== (post.production_day || null)) updateField(post.id, 'production_day', val)
                          }}
                        />
                      </td>

                      {/* Responsable prod */}
                      <td className="px-3 py-2.5">
                        <Select
                          value={post.responsible_prod || 'none'}
                          onValueChange={v => updateResponsable(post.id, 'prod', v)}>
                          <SelectTrigger className="h-7 text-xs w-full"><SelectValue placeholder="—" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">—</SelectItem>
                            {team.map(m => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>

                      {/* Responsable post-prod */}
                      <td className="px-3 py-2.5">
                        <Select
                          value={post.responsible_post_prod || 'none'}
                          onValueChange={v => updateResponsable(post.id, 'post_prod', v)}>
                          <SelectTrigger className="h-7 text-xs w-full"><SelectValue placeholder="—" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">—</SelectItem>
                            {team.map(m => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>

                      {/* Deadline + heure */}
                      <td className="px-3 py-2.5 space-y-1">
                        <Input
                          key={`deadline-${post.id}`}
                          type="date"
                          className={cn('h-7 text-xs w-36', isLate && 'border-red-300 bg-red-50')}
                          defaultValue={post.deadline || ''}
                          onBlur={e => {
                            const val = e.target.value
                            if (val && val !== (post.deadline || '')) onDeadlineSet(post, val)
                            else if (!val && post.deadline) updateField(post.id, 'deadline', null)
                          }}
                        />
                        <Input
                          key={`deadline-time-${post.id}`}
                          type="time"
                          className="h-7 text-xs w-36"
                          defaultValue={post.deadline_time || ''}
                          onBlur={e => {
                            const val = e.target.value || null
                            if (val !== (post.deadline_time || null)) updateField(post.id, 'deadline_time', val)
                          }}
                        />
                      </td>

                      {/* Statut production */}
                      <td className="px-3 py-2.5">
                        <Select
                          value={post.production_status}
                          onValueChange={v => updateField(post.id, 'production_status', v)}>
                          <SelectTrigger className={cn('h-7 text-xs w-full border', PROD_STATUS_CLASS[post.production_status])}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="en_cours">En cours</SelectItem>
                            <SelectItem value="en_retard">En retard</SelectItem>
                            <SelectItem value="termine">Terminé</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>

                      {/* Statut validation */}
                      <td className="px-3 py-2.5">
                        <Select
                          value={post.validation_status}
                          onValueChange={v => updateField(post.id, 'validation_status', v)}>
                          <SelectTrigger className={cn('h-7 text-xs w-full border', VALID_STATUS_CLASS[post.validation_status])}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="en_cours">En cours</SelectItem>
                            <SelectItem value="valide">Validé</SelectItem>
                            <SelectItem value="rejete">Rejeté</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>

                      {/* Commentaire */}
                      <td className="px-3 py-2.5">
                        <Input
                          key={`comment-${post.id}`}
                          className="h-7 text-xs w-full"
                          defaultValue={post.comment || ''}
                          placeholder="Commentaire..."
                          onBlur={e => {
                            const val = e.target.value || null
                            if (val !== (post.comment || null)) updateField(post.id, 'comment', val)
                          }}
                        />
                      </td>

                      {/* Jour post (depuis éditorial) */}
                      <td className="px-3 py-2.5 text-sm text-gray-600 whitespace-nowrap font-medium">
                        {new Date(post.post_date + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                      </td>

                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
    </div>
  )
}
