'use client'
import { useEffect, useState, useRef } from 'react'
import { useParams } from 'next/navigation'
import {
  collection, query, getDocs, addDoc, getDoc, doc,
  serverTimestamp, where, updateDoc, deleteDoc,
} from 'firebase/firestore'
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage'
import { db, storage } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { notifyAgency } from '@/lib/notifyAgency'
import { Client, EditorialPost, ContentFormat, SocialNetwork } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Plus, ExternalLink,
  Trash2, Pencil, ImagePlus, X, ZoomIn, FileDown,
} from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { FORMAT_LABELS, cn } from '@/lib/utils'
import { TruncatedText } from '@/components/ui/truncated-text'

const MONTH_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']
const FORMAT_COLORS: Record<string, string> = {
  video: '#10b981', visuel: '#3b82f6', carrousel: '#ec4899', photo: '#f59e0b', animation: '#f97316', story: '#8b5cf6',
}

const SOCIAL_NETWORKS: { key: SocialNetwork; label: string; color: string; bg: string; emoji: string }[] = [
  { key: 'instagram', label: 'Instagram', color: '#e1306c', bg: '#fce7f3', emoji: '📸' },
  { key: 'facebook',  label: 'Facebook',  color: '#1877f2', bg: '#eff6ff', emoji: '👥' },
  { key: 'tiktok',    label: 'TikTok',    color: '#000000', bg: '#f3f4f6', emoji: '🎵' },
  { key: 'x',         label: 'X',         color: '#000000', bg: '#f3f4f6', emoji: '✕'  },
  { key: 'linkedin',  label: 'LinkedIn',  color: '#0a66c2', bg: '#eff6ff', emoji: '💼' },
]

function getWeekOfMonth(dateStr: string): number {
  const d = new Date(dateStr + 'T12:00:00')
  const firstDay = new Date(d.getFullYear(), d.getMonth(), 1)
  return Math.ceil((d.getDate() + firstDay.getDay()) / 7)
}

function currentYearMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

type EntryType = 'post' | 'story'

const EMPTY_FORM = {
  title: '', format: 'video' as ContentFormat,
  post_date: '', post_time: '09:00',
  da_description: '', inspiration_link: '',
  reference_image_url: '',
  caption: '', call_to_action: '', hashtags: '',
  social_networks: [] as SocialNetwork[],
  type: 'post' as EntryType,
  post_status: 'en_attente' as import('@/types').PostStatus,
}

export default function EditorialCalendarPage() {
  const { clientId } = useParams<{ clientId: string }>()
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [client,       setClient]       = useState<Client | null>(null)
  const [posts,        setPosts]        = useState<EditorialPost[]>([])
  const [usersMap,     setUsersMap]     = useState<Record<string, string>>({})
  const [loading,      setLoading]      = useState(true)
  const [createOpen,   setCreateOpen]   = useState(false)
  const [editPost,     setEditPost]     = useState<EditorialPost | null>(null)
  const [currentMonth, setCurrentMonth] = useState(currentYearMonth)
  const [form,         setForm]         = useState(EMPTY_FORM)
  const [imageFile,    setImageFile]    = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string>('')
  const [uploading,    setUploading]    = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [lightboxUrl,  setLightboxUrl]  = useState<string>('')
  const [exporting,    setExporting]    = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    loadData()
  }, [clientId, currentMonth, authLoading])

  async function loadData() {
    setLoading(true)
    const [clientDoc, postsSnap, usersSnap] = await Promise.all([
      getDoc(doc(db, COLLECTIONS.CLIENTS, clientId)),
      getDocs(query(
        collection(db, COLLECTIONS.EDITORIAL_POSTS),
        where('client_id', '==', clientId),
        where('month', '==', currentMonth),
      )),
      getDocs(agencyId ? query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)) : collection(db, COLLECTIONS.USERS)),
    ])
    if (clientDoc.exists()) setClient(convertDoc<Client>(clientDoc.id, clientDoc.data()))
    // Map uid → full_name pour résoudre les anciens posts sans created_by_name
    const map: Record<string, string> = {}
    usersSnap.docs.forEach(d => { map[d.id] = d.data().full_name || '—' })
    setUsersMap(map)
    setPosts(
      postsSnap.docs
        .map(d => convertDoc<EditorialPost>(d.id, d.data()))
        .sort((a, b) => a.post_number - b.post_number)
    )
    setLoading(false)
  }

  function shiftMonth(delta: number) {
    const [y, m] = currentMonth.split('-').map(Number)
    const d = new Date(y, m - 1 + delta)
    setCurrentMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  function openCreate(type: EntryType = 'post') {
    setForm({ ...EMPTY_FORM, type })
    setEditPost(null)
    setImageFile(null)
    setImagePreview('')
    setUploadProgress(0)
    setCreateOpen(true)
  }

  function openEdit(post: EditorialPost) {
    setForm({
      title: post.title, format: post.format,
      post_date: post.post_date, post_time: post.post_time,
      da_description: post.da_description || '',
      inspiration_link: post.inspiration_link || '',
      reference_image_url: post.reference_image_url || '',
      caption: post.caption || '',
      call_to_action: post.call_to_action || '',
      hashtags: post.hashtags || '',
      social_networks: post.social_networks || [],
      type: post.type || 'post',
      post_status: post.post_status || 'en_attente',
    })
    setImageFile(null)
    setImagePreview(post.reference_image_url || '')
    setUploadProgress(0)
    setEditPost(post)
    setCreateOpen(true)
  }

  function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return toast.error('Image trop lourde (max 10 Mo)')
    if (!file.type.startsWith('image/')) return toast.error('Format non supporté')
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  function removeImage() {
    setImageFile(null)
    setImagePreview('')
    setForm(p => ({ ...p, reference_image_url: '' }))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function uploadImage(postId: string): Promise<string> {
    if (!imageFile) return form.reference_image_url
    const path = `editorial/${clientId}/${postId}/${Date.now()}_${imageFile.name}`
    const storageRef = ref(storage, path)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Délai dépassé : vérifiez les règles Firebase Storage ou votre connexion.'))
      }, 30_000)
      const task = uploadBytesResumable(storageRef, imageFile)
      task.on(
        'state_changed',
        snap => {
          const pct = snap.totalBytes > 0
            ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
            : 0
          setUploadProgress(pct)
        },
        err => { clearTimeout(timer); reject(err) },
        async () => {
          clearTimeout(timer)
          resolve(await getDownloadURL(task.snapshot.ref))
        },
      )
    })
  }

  async function savePost() {
    if (!form.title.trim() || !form.post_date) return toast.error('Titre et date de publication requis')
    const week = getWeekOfMonth(form.post_date)
    const format: ContentFormat = form.format
    setUploading(true)

    try {
      if (editPost) {
        // ── Mise à jour ──
        let imageUrl = form.reference_image_url
        let editImageWarning = false
        if (imageFile) {
          if (editPost.reference_image_url) {
            try { await deleteObject(ref(storage, editPost.reference_image_url)) } catch {}
          }
          try {
            imageUrl = await uploadImage(editPost.id)
          } catch (uploadErr: any) {
            console.warn('Image upload failed on edit:', uploadErr)
            editImageWarning = true
            imageUrl = editPost.reference_image_url || ''
          }
        } else if (!imagePreview && editPost.reference_image_url) {
          try { await deleteObject(ref(storage, editPost.reference_image_url)) } catch {}
          imageUrl = ''
        }

        await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, editPost.id), {
          title: form.title, format,
          post_date: form.post_date, post_time: form.post_time, week,
          da_description: form.da_description || null,
          inspiration_link: form.inspiration_link || null,
          reference_image_url: imageUrl || null,
          caption: form.type === 'story' ? null : (form.caption || null),
          call_to_action: form.type === 'story' ? null : (form.call_to_action || null),
          hashtags: form.type === 'story' ? null : (form.hashtags || null),
          social_networks: form.social_networks.length > 0 ? form.social_networks : null,
          type: form.type,
          post_status: form.post_status || 'en_attente',
        })

        // ── Sync tâche éditoriale ──
        if (editPost.task_id) {
          await updateDoc(doc(db, COLLECTIONS.TASKS, editPost.task_id), {
            title:    form.type === 'story' ? `Story: ${form.title}` : `Post: ${form.title}`,
            due_date: form.post_date,
            due_time: form.post_time || null,
            updated_at: serverTimestamp(),
          })
        }
        // ── Sync production posts ──
        const prodSnap = await getDocs(query(
          collection(db, COLLECTIONS.PRODUCTION_POSTS),
          where('editorial_post_id', '==', editPost.id),
        ))
        for (const d of prodSnap.docs) {
          await updateDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, d.id), {
            title: form.title, format, post_date: form.post_date,
          })
        }

        // ── Sync événement calendrier global ──
        const calEventTitle = form.type === 'story' ? `Story: ${form.title}` : `Post: ${form.title}`
        const calEventPayload = {
          title:              calEventTitle,
          start:              form.post_date,
          start_time:         form.post_time || null,
          type:               form.type === 'story' ? 'story' : 'post',
          editorial_post_id:  editPost.id,
        }

        if (editPost.calendar_event_id) {
          // ── Chemin rapide : ID stocké directement sur le post ──
          await updateDoc(doc(db, COLLECTIONS.EVENTS, editPost.calendar_event_id), calEventPayload)
        } else {
          // ── Chercher par editorial_post_id (posts créés avec la v2) ──
          const evSnap = await getDocs(query(
            collection(db, COLLECTIONS.EVENTS),
            where('editorial_post_id', '==', editPost.id),
          ))
          if (!evSnap.empty) {
            const evDoc = evSnap.docs[0]
            await updateDoc(doc(db, COLLECTIONS.EVENTS, evDoc.id), calEventPayload)
            // Rétrograde : stocker l'ID sur le post pour les prochaines fois
            await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, editPost.id), {
              calendar_event_id: evDoc.id,
            })
            setPosts(prev => prev.map(p => p.id === editPost.id ? { ...p, calendar_event_id: evDoc.id } : p))
          } else {
            // ── Aucun événement trouvé : en créer un et le relier ──
            const newEvRef = await addDoc(collection(db, COLLECTIONS.EVENTS), {
              ...calEventPayload,
              client_id:   clientId,
              all_day:     false,
              created_by:  user!.id,
              created_at:  serverTimestamp(),
            })
            await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, editPost.id), {
              calendar_event_id: newEvRef.id,
            })
            setPosts(prev => prev.map(p => p.id === editPost.id ? { ...p, calendar_event_id: newEvRef.id } : p))
          }
        }

        setPosts(prev => prev.map(p =>
          p.id === editPost.id
            ? { ...p, ...form, format, week, reference_image_url: imageUrl || undefined }
            : p
        ))
        if (editImageWarning) {
          toast.warning('Enregistrement mis à jour — image non uploadée (règles Firebase Storage à configurer)')
        } else {
          toast.success(`${form.type === 'story' ? 'Story' : 'Post'} mis à jour ✅`)
        }

      } else {
        // ── Création ──
        // Numérotation séparée posts / stories
        const sameType = posts.filter(p => (p.type || 'post') === form.type)
        const post_number = sameType.length + 1

        const editRef = await addDoc(collection(db, COLLECTIONS.EDITORIAL_POSTS), {
          client_id: clientId, month: currentMonth, post_number,
          title: form.title, week, post_date: form.post_date, post_time: form.post_time,
          format,
          da_description: form.da_description || null,
          inspiration_link: form.inspiration_link || null,
          reference_image_url: null,
          caption: form.type === 'story' ? null : (form.caption || null),
          call_to_action: form.type === 'story' ? null : (form.call_to_action || null),
          hashtags: form.type === 'story' ? null : (form.hashtags || null),
          social_networks: form.social_networks.length > 0 ? form.social_networks : null,
          type: form.type,
          post_status: form.post_status || 'en_attente',
          agency_id: agencyId,
          created_by: user!.id,
          created_by_name: user!.full_name,
          created_at: serverTimestamp(),
        })

        let imageUrl = ''
        let imageWarning = false
        if (imageFile) {
          try {
            imageUrl = await uploadImage(editRef.id)
            await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, editRef.id), {
              reference_image_url: imageUrl,
            })
          } catch (uploadErr: any) {
            console.warn('Image upload failed, post saved without image:', uploadErr)
            imageWarning = true
          }
        }

        // Auto-création du post de production
        await addDoc(collection(db, COLLECTIONS.PRODUCTION_POSTS), {
          editorial_post_id: editRef.id,
          client_id: clientId, month: currentMonth, post_number,
          title: form.title, format, post_date: form.post_date,
          production_day: null, responsible_prod: null, responsible_prod_user: null,
          responsible_post_prod: null, responsible_post_prod_user: null,
          deadline: null, deadline_time: null,
          production_status: 'en_cours', validation_status: 'en_cours',
          comment: null, post_status: 'en_attente', task_id: null,
          agency_id: agencyId,
          created_at: serverTimestamp(),
        })
        // Événement calendrier global (avec double lien editorial_post_id + calendar_event_id)
        const evRef = await addDoc(collection(db, COLLECTIONS.EVENTS), {
          title: form.type === 'story' ? `Story: ${form.title}` : `Post: ${form.title}`,
          start: form.post_date,
          start_time: form.post_time || null,
          all_day: false,
          type: form.type === 'story' ? 'story' : 'post',
          client_id: clientId,
          editorial_post_id: editRef.id,
          agency_id: agencyId,
          created_by: user!.id,
          created_at: serverTimestamp(),
        })
        // Auto-création tâche pour ce post/story (assignée au créateur)
        const postTaskRef = await addDoc(collection(db, COLLECTIONS.TASKS), {
          title:         form.type === 'story' ? `Story: ${form.title}` : `Post: ${form.title}`,
          description:   `Format: ${FORMAT_LABELS[form.format] || form.format}${form.social_networks?.length ? ' · ' + form.social_networks.join(', ') : ''}${form.post_time ? ' · ' + form.post_time : ''}`,
          status:        'todo',
          priority:      'medium',
          assigned_to:   user!.id,
          assigned_user: { full_name: user!.full_name },
          client_id:     clientId,
          client:        client ? { name: client.name } : null,
          due_date:      form.post_date,
          due_time:      form.post_time || null,
          task_source:   form.type === 'story' ? 'story' : 'post',
          editorial_post_id: editRef.id,
          agency_id:     agencyId,
          created_by:    user!.id,
          alarm_sent:    false,
          reminders_sent: [],
          created_at:    serverTimestamp(),
          updated_at:    serverTimestamp(),
        })

        // Stocker calendar_event_id + task_id sur le post pour sync directe future
        await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, editRef.id), {
          calendar_event_id: evRef.id,
          task_id: postTaskRef.id,
        })

        const newItem: EditorialPost = {
          id: editRef.id, client_id: clientId, month: currentMonth, post_number,
          week, created_by: user!.id, created_by_name: user!.full_name,
          created_at: new Date().toISOString(),
          ...form, format,
          reference_image_url: imageUrl || undefined,
          calendar_event_id: evRef.id,
          task_id: postTaskRef.id,
        }
        setPosts(prev => [...prev, newItem].sort((a, b) => a.post_number - b.post_number))
        if (imageWarning) {
          toast.warning(`${form.type === 'story' ? 'Story' : 'Post'} créé ✅ — image non uploadée`)
        } else {
          toast.success(`${form.type === 'story' ? 'Story' : 'Post'} créé ✅ Production auto-générée`)
        }

        notifyAgency(agencyId!, {
          type: 'activity',
          title: `📸 Nouveau ${form.type === 'story' ? 'story' : 'post'} planifié`,
          message: `${user!.full_name} a planifié "${form.title}" pour ${client?.name} le ${form.post_date}.`,
          link: `/clients/${clientId}`,
          actor_name: user!.full_name,
          actor_uid: user!.id,
        })
      }

      setCreateOpen(false)
      setForm(EMPTY_FORM)
      setEditPost(null)
      setImageFile(null)
      setImagePreview('')

    } catch (err: any) {
      console.error(err)
      const msg = err?.message?.includes('Délai')
        ? err.message
        : err?.code === 'storage/unauthorized'
          ? "Accès refusé au stockage — vérifiez les règles Firebase Storage."
          : "Erreur lors de la sauvegarde. Réessayez."
      toast.error(msg)
    } finally {
      setUploading(false)
      setUploadProgress(0)
    }
  }

  /** Renvoie true si l'utilisateur courant peut supprimer ce post */
  function canDeletePost(post: EditorialPost): boolean {
    if (!user) return false
    if (user.role === 'ceo' || user.role === 'manager') return true
    // Employés : seulement dans les 2 jours suivant la création
    const ageMs = Date.now() - new Date(post.created_at).getTime()
    return ageMs < 2 * 24 * 60 * 60 * 1000
  }

  async function deletePost(post: EditorialPost) {
    if (!canDeletePost(post)) {
      toast.error('Ce post a plus de 2 jours — seuls les managers et le CEO peuvent le supprimer.')
      return
    }
    const label = (post.type || 'post') === 'story' ? 'story' : 'post'
    if (!confirm(`Supprimer ${label === 'story' ? 'la story' : 'le post'} #${post.post_number} "${post.title}" ?`)) return
    if (post.reference_image_url) {
      try { await deleteObject(ref(storage, post.reference_image_url)) } catch {}
    }
    await deleteDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, post.id))

    // ── Supprimer la tâche éditoriale (post/story) ──
    if (post.task_id) {
      try { await deleteDoc(doc(db, COLLECTIONS.TASKS, post.task_id)) } catch {}
    }

    // ── Supprimer l'événement calendrier global lié ──
    if (post.calendar_event_id) {
      // Lien direct stocké sur le post
      try { await deleteDoc(doc(db, COLLECTIONS.EVENTS, post.calendar_event_id)) } catch {}
    } else {
      // Fallback : chercher par editorial_post_id
      const evSnap = await getDocs(query(
        collection(db, COLLECTIONS.EVENTS),
        where('editorial_post_id', '==', post.id),
      ))
      for (const d of evSnap.docs) await deleteDoc(doc(db, COLLECTIONS.EVENTS, d.id))
    }

    // ── Supprimer les posts de production + leurs tâches + événements deadline ──
    const prodSnap = await getDocs(query(
      collection(db, COLLECTIONS.PRODUCTION_POSTS),
      where('editorial_post_id', '==', post.id),
    ))
    for (const d of prodSnap.docs) {
      const prod = d.data()

      // ── Supprimer la tâche (par task_id ou fallback par production_post_id) ──
      if (prod.task_id) {
        try { await deleteDoc(doc(db, COLLECTIONS.TASKS, prod.task_id)) } catch {}
      } else {
        // Fallback : chercher les tâches liées à ce post de production
        const taskSnap = await getDocs(query(
          collection(db, COLLECTIONS.TASKS),
          where('production_post_id', '==', d.id),
        ))
        for (const t of taskSnap.docs) await deleteDoc(t.ref)
      }

      // ── Supprimer l'événement deadline (par delivery_event_id ou fallback par production_post_id) ──
      if (prod.delivery_event_id) {
        try { await deleteDoc(doc(db, COLLECTIONS.EVENTS, prod.delivery_event_id)) } catch {}
      } else {
        // Fallback : chercher les événements liés à ce post de production
        const evSnap = await getDocs(query(
          collection(db, COLLECTIONS.EVENTS),
          where('production_post_id', '==', d.id),
        ))
        for (const ev of evSnap.docs) await deleteDoc(ev.ref)
      }

      await deleteDoc(doc(db, COLLECTIONS.PRODUCTION_POSTS, d.id))
    }

    setPosts(prev => prev.filter(p => p.id !== post.id))
    toast.success(`${label === 'story' ? 'Story' : 'Post'} supprimé`)
  }

  // ── Export PDF ──────────────────────────────────────────────────────────────
  async function exportPDF() {
    if (posts.length === 0) return toast.error('Aucun contenu à exporter pour ce mois')
    if (!client) return
    setExporting(true)
    try {
      const [{ pdf }, { EditorialDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/components/pdf/EditorialDocument'),
      ])
      const blob = await pdf(
        // @ts-ignore
        <EditorialDocument posts={posts} client={client} month={currentMonth} />
      ).toBlob()
      const url  = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `calendrier-editorial-${client.name.toLowerCase().replace(/\s+/g, '-')}-${currentMonth}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('PDF téléchargé ✅')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de la génération du PDF')
    } finally {
      setExporting(false)
    }
  }

  const [y, m] = currentMonth.split('-').map(Number)
  const monthLabel = `${MONTH_FR[m - 1]} ${y}`

  // Contraintes date/heure pour éviter les dates/heures passées
  const todayStr = new Date().toISOString().split('T')[0]
  const nowTimeStr = new Date().toTimeString().slice(0, 5) // "HH:MM"
  const minTime = form.post_date === todayStr ? nowTimeStr : undefined

  const onlyPosts   = posts.filter(p => (p.type || 'post') === 'post')
  const onlyStories = posts.filter(p => p.type === 'story')

  // Stats par format (posts uniquement)
  const formatStats = onlyPosts.reduce<Record<string, number>>((acc, p) => {
    acc[p.format] = (acc[p.format] || 0) + 1; return acc
  }, {})

  // ── Rendu d'une section (posts ou stories) ────────────────────────────────
  function renderSection(items: EditorialPost[], type: EntryType) {
    const isStory = type === 'story'
    const label   = isStory ? 'Stories' : 'Posts'
    const color   = isStory ? 'text-purple-700' : 'text-blue-700'
    const bg      = isStory ? 'bg-purple-50' : 'bg-blue-50'

    if (items.length === 0) {
      return (
        <div className={`-mx-6 border-y border-gray-200 text-center py-12 ${bg}`}>
          <p className="text-gray-500 text-sm">
            Aucune {isStory ? 'story' : 'publication'} planifiée pour {monthLabel}
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => openCreate(type)}>
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            {isStory ? 'Ajouter une story' : 'Ajouter un post'}
          </Button>
        </div>
      )
    }

    return (
      <div className="-mx-6 bg-white border-y border-gray-200 overflow-x-auto shadow-sm">
        <table className={isStory ? 'w-full min-w-[900px]' : 'w-full min-w-[1300px]'}>
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left">
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-10">N°</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-10">Sem.</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Date & Heure</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Réseaux</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-44">Titre</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-16">Réf.</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-44">Orientation DA</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Créé par</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-24">Format</th>
              {!isStory && <>
                <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-48">Caption</th>
                <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Call to action</th>
                <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Hashtags</th>
              </>}
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Statut</th>
              <th className="px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-16">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map(post => (
              <tr key={post.id} className="hover:bg-gray-50 align-top group">
                <td className="px-3 py-3 text-sm font-bold text-gray-700">#{post.post_number}</td>
                <td className="px-3 py-3 text-sm text-gray-500 font-medium">S{post.week}</td>
                <td className="px-3 py-3">
                  <p className="text-sm font-medium text-gray-900">
                    {new Date(post.post_date + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">{post.post_time}</p>
                </td>
                <td className="px-3 py-3">
                  {post.social_networks && post.social_networks.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {post.social_networks.map(sn => {
                        const net = SOCIAL_NETWORKS.find(n => n.key === sn)
                        if (!net) return null
                        return (
                          <span key={sn}
                            className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: net.bg, color: net.color }}>
                            {net.emoji} {net.label}
                          </span>
                        )
                      })}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-300">—</span>
                  )}
                </td>
                <td className="px-3 py-3 text-sm font-medium text-gray-900">
                  <TruncatedText text={post.title} maxChars={40} label="Titre" />
                </td>

                {/* Miniature image de référence */}
                <td className="px-3 py-3">
                  {post.reference_image_url ? (
                    <button
                      onClick={() => setLightboxUrl(post.reference_image_url!)}
                      className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-blue-400 transition-all group/img">
                      <img src={post.reference_image_url} alt="réf" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity">
                        <ZoomIn className="h-4 w-4 text-white" />
                      </div>
                    </button>
                  ) : (
                    <span className="text-xs text-gray-300">—</span>
                  )}
                </td>

                <td className="px-3 py-3">
                  {post.da_description && (
                    <p className="text-xs text-gray-600 leading-relaxed">
                      <TruncatedText text={post.da_description} maxChars={80} label="Orientation DA" />
                    </p>
                  )}
                  {post.inspiration_link && (
                    <a href={post.inspiration_link} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs text-blue-600 mt-1 hover:underline">
                      <ExternalLink className="h-3 w-3" />Inspiration
                    </a>
                  )}
                  {!post.da_description && !post.inspiration_link && <span className="text-xs text-gray-300">—</span>}
                </td>

                {/* Créé par */}
                <td className="px-3 py-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full whitespace-nowrap">
                    {post.created_by_name || usersMap[post.created_by] || '—'}
                  </span>
                </td>

                <td className="px-3 py-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: (FORMAT_COLORS[post.format] || FORMAT_COLORS.video) + '20', color: FORMAT_COLORS[post.format] || FORMAT_COLORS.video }}>
                    {FORMAT_LABELS[post.format] || post.format}
                  </span>
                </td>
                {!isStory && <>
                  <td className="px-3 py-3 text-xs text-gray-600 leading-relaxed">
                    {post.caption
                      ? <TruncatedText text={post.caption} maxChars={80} label="Caption" />
                      : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-600">
                    {post.call_to_action
                      ? <TruncatedText text={post.call_to_action} maxChars={60} label="Call to action" />
                      : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-500 leading-relaxed">
                    {post.hashtags
                      ? <TruncatedText text={post.hashtags} maxChars={60} label="Hashtags" />
                      : <span className="text-gray-300">—</span>}
                  </td>
                </>}

                {/* ── Statut post (menu déroulant inline) ── */}
                <td className="px-3 py-3">
                  {(() => {
                    const s = post.post_status || 'en_attente'
                    const STATUS_CFG = {
                      en_attente: { label: '⏳ En attente', bg: '#fef3c7', color: '#92400e' },
                      poste:      { label: '✅ Posté',      bg: '#d1fae5', color: '#065f46' },
                      non_poste:  { label: '❌ Non posté',  bg: '#fee2e2', color: '#991b1b' },
                    } as const
                    const cfg = STATUS_CFG[s as keyof typeof STATUS_CFG] ?? { label: '—', bg: '#f3f4f6', color: '#6b7280' }
                    return (
                      <select
                        value={s}
                        onChange={async e => {
                          const newStatus = e.target.value as import('@/types').PostStatus
                          await updateDoc(doc(db, COLLECTIONS.EDITORIAL_POSTS, post.id), { post_status: newStatus })
                          setPosts(prev => prev.map(p => p.id === post.id ? { ...p, post_status: newStatus } : p))
                          // ── Sync tâche liée ──
                          if (post.task_id) {
                            const taskStatus = newStatus === 'poste' ? 'done'
                              : newStatus === 'non_poste' ? 'in_progress'
                              : 'todo'
                            await updateDoc(doc(db, COLLECTIONS.TASKS, post.task_id), {
                              status: taskStatus,
                              updated_at: serverTimestamp(),
                            })
                          }
                        }}
                        className="text-xs font-semibold px-2.5 py-1 rounded-full border-0 outline-none cursor-pointer appearance-none whitespace-nowrap"
                        style={{ background: cfg.bg, color: cfg.color }}
                      >
                        <option value="en_attente">⏳ En attente</option>
                        <option value="poste">✅ Posté</option>
                        <option value="non_poste">❌ Non posté</option>
                      </select>
                    )
                  })()}
                </td>

                <td className="px-3 py-3">
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(post)}>
                      <Pencil className="h-3.5 w-3.5 text-gray-500" />
                    </Button>
                    {canDeletePost(post) ? (
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deletePost(post)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-400" />
                      </Button>
                    ) : (
                      <span
                        title="Suppression bloquée après 2 jours — contacter un manager"
                        className="flex items-center justify-center h-7 w-7 rounded cursor-not-allowed"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-gray-300" />
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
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
              <p className="text-gray-500 text-sm">Calendrier éditorial</p>
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            <Link href={`/clients/${clientId}/production`}>
              <Button variant="outline">Calendrier de production</Button>
            </Link>
            <Button variant="outline" onClick={exportPDF} disabled={exporting || posts.length === 0}>
              <FileDown className="h-4 w-4 mr-2" />
              {exporting ? 'Génération…' : 'Exporter PDF'}
            </Button>
            <Button variant="outline" onClick={() => openCreate('story')}>
              <Plus className="h-4 w-4 mr-2" />Nouvelle story
            </Button>
            <Button onClick={() => openCreate('post')}>
              <Plus className="h-4 w-4 mr-2" />Nouveau post
            </Button>
          </div>
        </div>

        {/* ── Navigation mois ── */}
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
          <div className="flex gap-2 flex-wrap">
            {Object.entries(formatStats).map(([fmt, count]) => (
              <span key={fmt} className="text-xs font-medium px-3 py-1.5 rounded-full"
                style={{ backgroundColor: FORMAT_COLORS[fmt] + '20', color: FORMAT_COLORS[fmt] }}>
                {count} {FORMAT_LABELS[fmt] || fmt}
              </span>
            ))}
            {onlyPosts.length > 0 && (
              <span className="text-xs font-medium px-3 py-1.5 rounded-full bg-blue-50 text-blue-700">
                {onlyPosts.length} post{onlyPosts.length > 1 ? 's' : ''}
              </span>
            )}
            {onlyStories.length > 0 && (
              <span className="text-xs font-medium px-3 py-1.5 rounded-full bg-purple-50 text-purple-700">
                {onlyStories.length} stor{onlyStories.length > 1 ? 'ies' : 'y'}
              </span>
            )}
          </div>
        </div>

        {/* ── Contenu ── */}
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : (
          <div className="space-y-8">

            {/* ── Section Posts ── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-gray-900">📢 Posts</span>
                  {onlyPosts.length > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      {onlyPosts.length}
                    </span>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => openCreate('post')}>
                  <Plus className="h-3.5 w-3.5 mr-1.5" />Nouveau post
                </Button>
              </div>
              {renderSection(onlyPosts, 'post')}
            </div>

            {/* ── Section Stories ── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-gray-900">📖 Stories</span>
                  {onlyStories.length > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                      {onlyStories.length}
                    </span>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => openCreate('story')}>
                  <Plus className="h-3.5 w-3.5 mr-1.5" />Nouvelle story
                </Button>
              </div>
              {renderSection(onlyStories, 'story')}
            </div>

          </div>
        )}
      </div>

      {/* ── Dialog création / édition ── */}
      <Dialog open={createOpen} onOpenChange={open => {
        if (!open) { setCreateOpen(false); setForm(EMPTY_FORM); setEditPost(null); setImageFile(null); setImagePreview('') }
        else setCreateOpen(true)
      }}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editPost
                ? `Modifier ${form.type === 'story' ? 'la story' : 'le post'} #${editPost.post_number}`
                : `Nouveau${form.type === 'story' ? 'lle story' : ' post'} — ${client?.name} — ${monthLabel}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">

            {/* Titre */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Titre {form.type === 'story' ? 'de la story' : 'du post'} *
              </label>
              <Input value={form.title}
                onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                placeholder={form.type === 'story' ? 'Ex: Story promotionnelle semaine 3...' : 'Ex: Lancement collection été 2026...'} />
            </div>

            {/* Format (uniquement pour les posts) + Date + Heure */}
            {form.type === 'post' ? (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
                  <Select value={form.format} onValueChange={v => setForm(p => ({ ...p, format: v as ContentFormat }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(FORMAT_LABELS).filter(([k]) => k !== 'story').map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date de publication *</label>
                  <Input type="date" value={form.post_date} min={todayStr}
                    onChange={e => setForm(p => ({ ...p, post_date: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Heure</label>
                  <Input type="time" value={form.post_time} min={minTime}
                    onChange={e => setForm(p => ({ ...p, post_time: e.target.value }))} />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
                  <Select value={form.format} onValueChange={v => setForm(p => ({ ...p, format: v as ContentFormat }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(FORMAT_LABELS).filter(([k]) => k !== 'story').map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date de publication *</label>
                  <Input type="date" value={form.post_date} min={todayStr}
                    onChange={e => setForm(p => ({ ...p, post_date: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Heure</label>
                  <Input type="time" value={form.post_time} min={minTime}
                    onChange={e => setForm(p => ({ ...p, post_time: e.target.value }))} />
                </div>
              </div>
            )}

            {form.post_date && (
              <p className="text-xs text-blue-600 -mt-2">
                📅 Semaine {getWeekOfMonth(form.post_date)} du mois
              </p>
            )}

            {/* Réseaux sociaux */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Réseaux de publication
                {form.social_networks.length > 0 && (
                  <span className="ml-2 text-xs text-blue-600 font-normal">{form.social_networks.length} sélectionné{form.social_networks.length > 1 ? 's' : ''}</span>
                )}
              </label>
              <div className="flex flex-wrap gap-2">
                {SOCIAL_NETWORKS.map(net => {
                  const selected = form.social_networks.includes(net.key)
                  return (
                    <button
                      key={net.key}
                      type="button"
                      onClick={() => setForm(p => ({
                        ...p,
                        social_networks: selected
                          ? p.social_networks.filter(s => s !== net.key)
                          : [...p.social_networks, net.key],
                      }))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border-2 transition-all"
                      style={selected ? {
                        backgroundColor: net.bg,
                        borderColor: net.color,
                        color: net.color,
                      } : {
                        backgroundColor: 'white',
                        borderColor: '#e5e7eb',
                        color: '#6b7280',
                      }}
                    >
                      <span>{net.emoji}</span>
                      {net.label}
                      {selected && <span className="ml-0.5 text-xs">✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* DA */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Orientation Direction Artistique</label>
              <Textarea value={form.da_description}
                onChange={e => setForm(p => ({ ...p, da_description: e.target.value }))}
                rows={3} placeholder="Ambiance, couleurs, mood, éléments visuels attendus, style photo..." />
            </div>

            {/* Lien inspiration */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Lien d'inspiration</label>
              <Input type="url" value={form.inspiration_link}
                onChange={e => setForm(p => ({ ...p, inspiration_link: e.target.value }))}
                placeholder="https://www.instagram.com/p/..." />
            </div>

            {/* Image de référence */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Image de référence
                <span className="text-xs font-normal text-gray-400 ml-2">JPG, PNG, WebP — max 10 Mo</span>
              </label>
              {imagePreview ? (
                <div className="relative inline-block w-full">
                  <img
                    src={imagePreview}
                    alt="Référence"
                    className="w-full max-h-56 object-contain rounded-xl border border-gray-200 bg-gray-50"
                  />
                  <button
                    onClick={removeImage}
                    className="absolute top-2 right-2 bg-white rounded-full p-1 shadow-md border border-gray-200 hover:bg-red-50 transition-colors">
                    <X className="h-4 w-4 text-gray-500" />
                  </button>
                  {uploading && uploadProgress > 0 && uploadProgress < 100 && (
                    <div className="absolute bottom-0 left-0 right-0 bg-white/80 rounded-b-xl px-3 py-2">
                      <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full transition-all"
                          style={{ width: `${uploadProgress}%` }} />
                      </div>
                      <p className="text-xs text-gray-500 mt-1 text-center">Upload… {uploadProgress}%</p>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-300 rounded-xl py-8 flex flex-col items-center gap-2 text-gray-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50/30 transition-all">
                  <ImagePlus className="h-8 w-8" />
                  <span className="text-sm font-medium">Cliquez pour ajouter une image</span>
                  <span className="text-xs">ou glissez-déposez ici</span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImagePick}
              />
            </div>

            {/* Caption + CTA + Hashtags (posts uniquement) */}
            {form.type === 'post' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Caption</label>
                  <Textarea value={form.caption}
                    onChange={e => setForm(p => ({ ...p, caption: e.target.value }))}
                    rows={4} placeholder="Texte de la publication, émojis, mise en forme..." />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Call to action</label>
                  <Input value={form.call_to_action}
                    onChange={e => setForm(p => ({ ...p, call_to_action: e.target.value }))}
                    placeholder="Ex: Découvrez en lien bio · Réservez maintenant..." />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hashtags</label>
                  <Textarea value={form.hashtags}
                    onChange={e => setForm(p => ({ ...p, hashtags: e.target.value }))}
                    rows={2} placeholder="#hashtag1 #hashtag2 #hashtag3..." />
                </div>
              </>
            )}

            {/* Statut de publication */}
            <div className="pt-2 border-t border-gray-100">
              <label className="block text-sm font-medium text-gray-700 mb-2">Statut de publication</label>
              <div className="flex gap-2">
                {(['en_attente', 'poste', 'non_poste'] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm(p => ({ ...p, post_status: s }))}
                    className="flex-1 py-2 rounded-lg text-xs font-semibold border-2 transition-all"
                    style={{
                      borderColor: form.post_status === s
                        ? s === 'poste' ? '#10b981' : s === 'non_poste' ? '#ef4444' : '#f59e0b'
                        : 'transparent',
                      background: form.post_status === s
                        ? s === 'poste' ? '#d1fae5' : s === 'non_poste' ? '#fee2e2' : '#fef3c7'
                        : 'var(--bg-elevated)',
                      color: form.post_status === s
                        ? s === 'poste' ? '#065f46' : s === 'non_poste' ? '#991b1b' : '#92400e'
                        : 'var(--text-secondary)',
                    }}
                  >
                    {s === 'en_attente' ? '⏳ En attente' : s === 'poste' ? '✅ Posté' : '❌ Non posté'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3">
              <Button onClick={savePost} disabled={uploading} className="flex-1">
                {uploading
                  ? (imageFile && uploadProgress > 0
                      ? `Upload… ${uploadProgress}%`
                      : 'Enregistrement…')
                  : editPost
                    ? 'Enregistrer les modifications'
                    : form.type === 'story' ? 'Créer la story' : 'Créer le post'}
              </Button>
              <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={uploading}>
                Annuler
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Lightbox ── */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}>
          <div className="relative max-w-4xl max-h-full" onClick={e => e.stopPropagation()}>
            <img src={lightboxUrl} alt="Référence" className="max-w-full max-h-[85vh] rounded-xl object-contain shadow-2xl" />
            <button
              onClick={() => setLightboxUrl('')}
              className="absolute -top-3 -right-3 bg-white rounded-full p-1.5 shadow-lg hover:bg-gray-100">
              <X className="h-5 w-5 text-gray-700" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
