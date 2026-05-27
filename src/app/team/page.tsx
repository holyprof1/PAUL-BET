'use client'
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/store/useAuthStore'
import { collection, getDocs, updateDoc, doc, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { notifyAgency } from '@/lib/notifyAgency'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { User, UserRole } from '@/types'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getInitials, ROLE_LABELS, JOB_TITLE_LABELS, JOB_TITLE_ROLE, JOB_TITLE_DEPT } from '@/lib/utils'
import { Mail, Search, Users, Crown, Briefcase, UserPlus, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

const ROLE_COLORS = {
  ceo:      { badge: 'destructive' as const, bg: 'bg-purple-50', text: 'text-purple-700', avatar: 'bg-purple-100 text-purple-700' },
  manager:  { badge: 'default'     as const, bg: 'bg-blue-50',   text: 'text-blue-700',   avatar: 'bg-blue-100 text-blue-700' },
  employee: { badge: 'secondary'   as const, bg: 'bg-gray-50',   text: 'text-gray-600',   avatar: 'bg-gray-100 text-gray-600' },
}

const ROLE_ORDER = { ceo: 0, manager: 1, employee: 2 }

const ROLE_ICONS = {
  ceo:      Crown,
  manager:  Briefcase,
  employee: Users,
}

const JOB_GROUPS = [
  { label: 'Direction',          jobs: ['directeur_general'] },
  { label: 'Management',         jobs: ['manager','directeur_creatif','directeur_clientele','directeur_social_media','directeur_strategie','chef_projet_senior','traffic_manager_senior'] },
  { label: 'Création',           jobs: ['designer_graphique','motion_designer','photographe_videaste','copywriter','developpeur_web'] },
  { label: 'Social Media',       jobs: ['social_media_manager','community_manager'] },
  { label: 'Clientèle & Projet', jobs: ['account_manager','chef_projet','traffic_manager','charge_communication'] },
  { label: 'Stratégie',          jobs: ['stratege'] },
  { label: 'Production',         jobs: ['responsable_production','charge_production','cadreur','assistant_cadreur'] },
  { label: 'Autre',              jobs: ['stagiaire','autre'] },
]

const EMPTY_FORM = {
  email: '', full_name: '', password: '',
  job_title: 'designer_graphique',
  role: 'employee' as UserRole,
  department: '',
}

export default function TeamPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [team,    setTeam]    = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [search,  setSearch]  = useState('')

  // Création
  const [createOpen, setCreateOpen] = useState(false)
  const [creating,   setCreating]   = useState(false)
  const [form,       setForm]       = useState(EMPTY_FORM)

  // Édition
  const [editTarget, setEditTarget] = useState<User | null>(null)
  const [editForm,   setEditForm]   = useState({ full_name: '', job_title: 'autre', role: 'employee' as UserRole, department: '' })
  const [saving,     setSaving]     = useState(false)

  // Suppression
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)
  const [deleting,     setDeleting]     = useState(false)

  async function loadTeam() {
    if (!agencyId) return
    const snap = await getDocs(query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)))
    const users = snap.docs
      .map(d => convertDoc<User>(d.id, d.data()))
      .filter(u => u.is_active)
      .sort((a, b) => {
        const rd = (ROLE_ORDER[a.role] ?? 3) - (ROLE_ORDER[b.role] ?? 3)
        return rd !== 0 ? rd : a.full_name.localeCompare(b.full_name)
      })
    setTeam(users)
    setLoading(false)
  }

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    loadTeam()
  }, [authLoading])

  // ── Création ────────────────────────────────────────────────────────────────
  function onJobTitleChange(job_title: string) {
    const role       = JOB_TITLE_ROLE[job_title] || 'employee'
    const department = JOB_TITLE_DEPT[job_title] || ''
    setForm(p => ({ ...p, job_title, role, department }))
  }

  async function handleCreate() {
    if (!form.full_name.trim()) return toast.error('Nom requis')
    if (!form.email.trim())     return toast.error('Email requis')
    if (!form.password.trim())  return toast.error('Mot de passe requis')
    setCreating(true)
    try {
      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email:      form.email,
          full_name:  form.full_name,
          password:   form.password,
          role:       form.role,
          job_title:  form.job_title,
          department: form.department,
          agency_id:  agencyId,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      toast.success('Membre créé avec succès')
      setCreateOpen(false)
      setForm(EMPTY_FORM)
      await loadTeam()
      notifyAgency(agencyId!, {
        type: 'activity',
        title: '👤 Nouveau membre ajouté',
        message: `${user!.full_name} a ajouté ${form.full_name} à l'équipe en tant que ${form.role}.`,
        link: '/team',
        actor_name: user!.full_name,
        actor_uid: user!.id,
      })
    } catch (e: any) {
      toast.error(e.message || 'Erreur lors de la création')
    } finally {
      setCreating(false)
    }
  }

  // ── Édition ──────────────────────────────────────────────────────────────────
  function openEdit(member: User) {
    setEditForm({
      full_name:  member.full_name,
      job_title:  member.job_title || 'autre',
      role:       member.role,
      department: member.department || '',
    })
    setEditTarget(member)
  }

  function onEditJobTitleChange(job_title: string) {
    const role       = JOB_TITLE_ROLE[job_title] || 'employee'
    const department = JOB_TITLE_DEPT[job_title] || ''
    setEditForm(p => ({ ...p, job_title, role, department }))
  }

  async function handleEdit() {
    if (!editTarget || !editForm.full_name.trim()) return toast.error('Nom requis')
    setSaving(true)
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, editTarget.id), {
        full_name:  editForm.full_name,
        job_title:  editForm.job_title  || null,
        role:       editForm.role,
        department: editForm.department || null,
      })
      setTeam(prev => prev.map(u => u.id === editTarget.id
        ? { ...u, full_name: editForm.full_name, job_title: editForm.job_title, role: editForm.role, department: editForm.department }
        : u
      ))
      toast.success('Membre mis à jour')
      setEditTarget(null)
    } catch {
      toast.error('Erreur lors de la mise à jour')
    } finally {
      setSaving(false)
    }
  }

  // ── Suppression (désactivation) ───────────────────────────────────────────────
  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, deleteTarget.id), { is_active: false })
      setTeam(prev => prev.filter(u => u.id !== deleteTarget.id))
      toast.success(`${deleteTarget.full_name} retiré de l'équipe`)
      setDeleteTarget(null)
    } catch {
      toast.error('Erreur lors de la suppression')
    } finally {
      setDeleting(false)
    }
  }

  // ── Filtrage / regroupement ───────────────────────────────────────────────────
  const filtered = team.filter(u =>
    !search ||
    u.full_name.toLowerCase().includes(search.toLowerCase()) ||
    (u.job_title && JOB_TITLE_LABELS[u.job_title]?.toLowerCase().includes(search.toLowerCase())) ||
    (u.department && u.department.toLowerCase().includes(search.toLowerCase()))
  )

  const byRole = {
    ceo:      filtered.filter(u => u.role === 'ceo'),
    manager:  filtered.filter(u => u.role === 'manager'),
    employee: filtered.filter(u => u.role === 'employee'),
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )

  // ── Sélecteur de poste (réutilisé dans les deux dialogs) ────────────────────
  const JobSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Choisir un poste" /></SelectTrigger>
      <SelectContent>
        {JOB_GROUPS.map(group => (
          <SelectGroup key={group.label}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.jobs.map(job => (
              <SelectItem key={job} value={job}>{JOB_TITLE_LABELS[job]}</SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div className="space-y-8">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Équipe</h1>
          <p className="text-gray-500 mt-1">{team.length} membres actifs</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              className="pl-9"
              placeholder="Rechercher..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <Button onClick={() => { setForm(EMPTY_FORM); setCreateOpen(true) }} className="gap-2">
            <UserPlus className="h-4 w-4" />
            Ajouter un membre
          </Button>
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <Users className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">Aucun membre trouvé</p>
        </div>
      )}

      {/* ── Sections par rôle ── */}
      {(['ceo', 'manager', 'employee'] as const).map(role => {
        const list = byRole[role]
        if (list.length === 0) return null
        const cfg  = ROLE_COLORS[role]
        const Icon = ROLE_ICONS[role]
        const roleLabel = role === 'ceo' ? 'Direction' : role === 'manager' ? 'Management' : 'Équipe opérationnelle'

        return (
          <div key={role} className="space-y-3">
            <div className="flex items-center gap-2">
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold ${cfg.bg} ${cfg.text}`}>
                <Icon className="h-4 w-4" />
                {roleLabel}
              </div>
              <span className="text-sm text-gray-400">{list.length} membre{list.length > 1 ? 's' : ''}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {list.map(member => (
                <Card key={member.id} className="group overflow-hidden hover:shadow-md transition-shadow">
                  <div className={`h-1.5 w-full ${
                    role === 'ceo' ? 'bg-purple-400' : role === 'manager' ? 'bg-blue-400' : 'bg-gray-200'
                  }`} />
                  <CardContent className="p-5">
                    <div className="flex items-start gap-4">
                      <Avatar className="h-14 w-14 shrink-0">
                        <AvatarImage src={member.avatar_url} />
                        <AvatarFallback className={`text-lg font-semibold ${cfg.avatar}`}>
                          {getInitials(member.full_name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-gray-900">{member.full_name}</p>
                          {/* Boutons action — visibles au hover */}
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <button
                              onClick={() => openEdit(member)}
                              className="p-1.5 rounded-md text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              title="Modifier"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(member)}
                              className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Supprimer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {member.job_title && (
                          <p className="text-sm text-gray-600 mt-0.5">
                            {JOB_TITLE_LABELS[member.job_title] || member.job_title}
                          </p>
                        )}

                        {member.department && (
                          <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 mt-1">
                            {member.department}
                          </span>
                        )}

                        <div className="flex items-center gap-1.5 mt-2 text-sm text-gray-500">
                          <Mail className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{member.email}</span>
                        </div>

                        <div className="mt-2">
                          <Badge variant={cfg.badge} className="text-xs">
                            {ROLE_LABELS[member.role]}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )
      })}

      {/* ── Dialog : Ajouter un membre ── */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Ajouter un membre
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Nom complet *</label>
              <Input placeholder="Jean Dupont" value={form.full_name} onChange={e => setForm(p => ({ ...p, full_name: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Email *</label>
              <Input type="email" placeholder="jean@agence.com" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Mot de passe *</label>
              <Input type="password" placeholder="Minimum 6 caractères" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Poste</label>
              <JobSelect value={form.job_title} onChange={onJobTitleChange} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Rôle</label>
                <div className="px-3 py-2 rounded-md border bg-gray-50 text-sm text-gray-600">{ROLE_LABELS[form.role] || form.role}</div>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Département</label>
                <div className="px-3 py-2 rounded-md border bg-gray-50 text-sm text-gray-600">{form.department || '—'}</div>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setCreateOpen(false)} disabled={creating}>Annuler</Button>
              <Button className="flex-1" onClick={handleCreate} disabled={creating}>{creating ? 'Création...' : 'Créer le compte'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Dialog : Modifier un membre ── */}
      <Dialog open={!!editTarget} onOpenChange={open => { if (!open) setEditTarget(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5" />
              Modifier le membre
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Nom complet *</label>
              <Input placeholder="Jean Dupont" value={editForm.full_name} onChange={e => setEditForm(p => ({ ...p, full_name: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Email</label>
              <div className="px-3 py-2 rounded-md border bg-gray-50 text-sm text-gray-500">{editTarget?.email}</div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Poste</label>
              <JobSelect value={editForm.job_title} onChange={onEditJobTitleChange} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Rôle</label>
                <div className="px-3 py-2 rounded-md border bg-gray-50 text-sm text-gray-600">{ROLE_LABELS[editForm.role] || editForm.role}</div>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Département</label>
                <div className="px-3 py-2 rounded-md border bg-gray-50 text-sm text-gray-600">{editForm.department || '—'}</div>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setEditTarget(null)} disabled={saving}>Annuler</Button>
              <Button className="flex-1" onClick={handleEdit} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Dialog : Confirmer la suppression ── */}
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />
              Supprimer le membre
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-1">
            <p className="text-sm text-gray-600">
              Voulez-vous vraiment retirer{' '}
              <span className="font-semibold text-gray-900">{deleteTarget?.full_name}</span>{' '}
              de l'équipe ?
            </p>
            <p className="text-xs text-gray-400">Le compte sera désactivé et n'apparaîtra plus dans l'équipe.</p>
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setDeleteTarget(null)} disabled={deleting}>Annuler</Button>
              <Button variant="destructive" className="flex-1" onClick={handleDelete} disabled={deleting}>{deleting ? 'Suppression...' : 'Supprimer'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
