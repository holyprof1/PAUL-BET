'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { collection, getDocs, updateDoc, doc, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { User, UserRole } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Plus, Shield, UserX, UserCheck, Mail, Pencil,
  Crown, Briefcase, Users, ChevronDown,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  getInitials, ROLE_LABELS, formatDate,
  JOB_TITLE_LABELS, JOB_TITLE_ROLE, JOB_TITLE_DEPT,
} from '@/lib/utils'

// ── Postes regroupés par niveau hiérarchique ──────────────────────────────────
const JOB_GROUPS = [
  {
    label: 'Direction',
    jobs: ['directeur_general'],
  },
  {
    label: 'Management',
    jobs: ['manager','directeur_creatif','directeur_clientele','directeur_social_media','directeur_strategie','chef_projet_senior','traffic_manager_senior'],
  },
  {
    label: 'Création',
    jobs: ['designer_graphique','motion_designer','photographe_videaste','copywriter','developpeur_web'],
  },
  {
    label: 'Social Media',
    jobs: ['social_media_manager','community_manager'],
  },
  {
    label: 'Clientèle & Projet',
    jobs: ['account_manager','chef_projet','traffic_manager','charge_communication'],
  },
  {
    label: 'Stratégie',
    jobs: ['stratege'],
  },
  {
    label: 'Production',
    jobs: ['responsable_production','charge_production','cadreur','assistant_cadreur'],
  },
  {
    label: 'Autre',
    jobs: ['stagiaire','autre'],
  },
]

const ROLE_CONFIG = {
  ceo:      { label: 'CEO',     bg: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', icon: Crown,    badgeVariant: 'destructive' as const },
  manager:  { label: 'Manager', bg: 'bg-blue-50',   border: 'border-blue-200',   text: 'text-blue-700',   icon: Briefcase, badgeVariant: 'default' as const },
  employee: { label: 'Équipe',  bg: 'bg-gray-50',   border: 'border-gray-200',   text: 'text-gray-700',   icon: Users,    badgeVariant: 'secondary' as const },
}

const EMPTY_FORM = {
  email: '', full_name: '', password: '',
  job_title: 'designer_graphique',
  role: 'employee' as UserRole,
  department: '',
}

export default function AdminPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const router   = useRouter()
  const [users,      setUsers]      = useState<User[]>([])
  const [loading,    setLoading]    = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [editUser,   setEditUser]   = useState<User | null>(null)
  const [creating,   setCreating]   = useState(false)
  const [form,       setForm]       = useState(EMPTY_FORM)

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    if (user.role !== 'ceo') { router.push('/dashboard'); return }
    loadUsers()
  }, [user, agencyId, authLoading])

  async function loadUsers() {
    if (!agencyId) return
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId))
    )
    const list = snap.docs
      .map(d => convertDoc<User>(d.id, d.data()))
      .sort((a, b) => {
        const order = { ceo: 0, manager: 1, employee: 2 }
        const rd = (order[a.role] ?? 3) - (order[b.role] ?? 3)
        return rd !== 0 ? rd : a.full_name.localeCompare(b.full_name)
      })
    setUsers(list)
    setLoading(false)
  }

  // Quand le poste change → auto-remplir rôle et département
  function onJobTitleChange(job_title: string) {
    const role       = JOB_TITLE_ROLE[job_title] || 'employee'
    const department = JOB_TITLE_DEPT[job_title] || ''
    setForm(p => ({ ...p, job_title, role, department }))
  }

  function openCreate() {
    setForm(EMPTY_FORM)
    setEditUser(null)
    setCreateOpen(true)
  }

  function openEdit(u: User) {
    setForm({
      email: u.email,
      full_name: u.full_name,
      password: '',
      job_title: u.job_title || 'autre',
      role: u.role,
      department: u.department || '',
    })
    setEditUser(u)
    setCreateOpen(true)
  }

  async function saveUser() {
    if (!form.full_name.trim()) return toast.error('Nom requis')
    if (!editUser && (!form.email.trim() || !form.password.trim())) return toast.error('Email et mot de passe requis')
    setCreating(true)

    try {
      if (editUser) {
        // ── Mise à jour ──
        await updateDoc(doc(db, COLLECTIONS.USERS, editUser.id), {
          full_name:  form.full_name,
          role:       form.role,
          job_title:  form.job_title || null,
          department: form.department || null,
        })
        setUsers(prev => prev.map(u => u.id === editUser.id
          ? { ...u, full_name: form.full_name, role: form.role, job_title: form.job_title, department: form.department }
          : u
        ))
        toast.success('Profil mis à jour')
      } else {
        // ── Création via API Admin ──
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
        await loadUsers()
        toast.success('Compte créé')
      }
      setCreateOpen(false)
      setEditUser(null)
      setForm(EMPTY_FORM)
    } catch (e: any) {
      toast.error(e.message || 'Erreur')
    } finally {
      setCreating(false)
    }
  }

  async function toggleActive(userId: string, isActive: boolean) {
    if (userId === user?.id) return toast.error('Impossible de vous désactiver vous-même')
    await updateDoc(doc(db, COLLECTIONS.USERS, userId), { is_active: !isActive })
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_active: !isActive } : u))
    toast.success(isActive ? 'Compte désactivé' : 'Compte réactivé')
  }

  const ceos      = users.filter(u => u.role === 'ceo')
  const managers  = users.filter(u => u.role === 'manager')
  const employees = users.filter(u => u.role === 'employee')

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )

  return (
    <div className="space-y-8">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">Administration</h1>
          </div>
          <p className="text-gray-500 mt-1">{users.length} membres · Accès CEO uniquement</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />Ajouter un membre
        </Button>
      </div>

      {/* ── Stats ── */}
      <div className="grid grid-cols-3 gap-4">
        {([['ceo', ceos], ['manager', managers], ['employee', employees]] as [UserRole, User[]][]).map(([role, list]) => {
          const cfg = ROLE_CONFIG[role]
          const Icon = cfg.icon
          return (
            <div key={role} className={`rounded-xl border p-5 ${cfg.bg} ${cfg.border}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm font-medium ${cfg.text}`}>{cfg.label}</p>
                  <p className="text-3xl font-bold text-gray-900 mt-1">{list.length}</p>
                  <p className="text-xs text-gray-500 mt-1">{list.filter(u => u.is_active).length} actifs</p>
                </div>
                <Icon className={`h-8 w-8 ${cfg.text} opacity-50`} />
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Organigramme ── */}

      {/* CEO */}
      {ceos.length > 0 && (
        <OrgSection
          title="Direction"
          subtitle="Niveau 1"
          color="purple"
          icon={<Crown className="h-4 w-4" />}
          users={ceos}
          currentUserId={user?.id || ''}
          onEdit={openEdit}
          onToggle={toggleActive}
        />
      )}

      {/* Flèche */}
      {ceos.length > 0 && managers.length > 0 && (
        <div className="flex justify-center">
          <ChevronDown className="h-6 w-6 text-gray-300" />
        </div>
      )}

      {/* Managers */}
      {managers.length > 0 && (
        <OrgSection
          title="Management"
          subtitle="Niveau 2 · Peut attribuer des tâches aux employés"
          color="blue"
          icon={<Briefcase className="h-4 w-4" />}
          users={managers}
          currentUserId={user?.id || ''}
          onEdit={openEdit}
          onToggle={toggleActive}
        />
      )}

      {/* Flèche */}
      {managers.length > 0 && employees.length > 0 && (
        <div className="flex justify-center">
          <ChevronDown className="h-6 w-6 text-gray-300" />
        </div>
      )}

      {/* Employees */}
      {employees.length > 0 && (
        <OrgSection
          title="Équipe"
          subtitle="Niveau 3 · Membres opérationnels"
          color="gray"
          icon={<Users className="h-4 w-4" />}
          users={employees}
          currentUserId={user?.id || ''}
          onEdit={openEdit}
          onToggle={toggleActive}
        />
      )}

      {/* ── Dialog Création / Édition ── */}
      <Dialog open={createOpen} onOpenChange={open => { if (!open) { setCreateOpen(false); setEditUser(null); setForm(EMPTY_FORM) } else setCreateOpen(true) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editUser ? `Modifier — ${editUser.full_name}` : 'Ajouter un membre'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nom complet *</label>
              <Input value={form.full_name} onChange={e => setForm(p => ({ ...p, full_name: e.target.value }))} placeholder="Prénom Nom" />
            </div>

            {!editUser && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                  <Input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="prenom.nom@agence.com" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mot de passe temporaire *</label>
                  <Input type="password" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} placeholder="Min. 8 caractères" />
                </div>
              </>
            )}

            {/* Poste — clé du formulaire */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Poste dans l'agence</label>
              <Select value={form.job_title} onValueChange={onJobTitleChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {JOB_GROUPS.map(group => (
                    <SelectGroup key={group.label}>
                      <SelectLabel>{group.label}</SelectLabel>
                      {group.jobs.map(job => (
                        <SelectItem key={job} value={job}>
                          {JOB_TITLE_LABELS[job]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Rôle hiérarchique — auto depuis le poste, modifiable */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Niveau hiérarchique
                  <span className="text-xs text-gray-400 ml-1">(auto)</span>
                </label>
                <Select value={form.role} onValueChange={v => setForm(p => ({ ...p, role: v as UserRole }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ceo">CEO</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                    <SelectItem value="employee">Employé</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Département
                  <span className="text-xs text-gray-400 ml-1">(auto)</span>
                </label>
                <Input
                  value={form.department}
                  onChange={e => setForm(p => ({ ...p, department: e.target.value }))}
                  placeholder="Ex: Création"
                />
              </div>
            </div>

            {/* Résumé des droits */}
            <div className={`rounded-lg p-3 text-xs space-y-1 ${
              form.role === 'ceo'      ? 'bg-purple-50 text-purple-700' :
              form.role === 'manager'  ? 'bg-blue-50 text-blue-700' :
                                         'bg-gray-50 text-gray-600'
            }`}>
              {form.role === 'ceo' && <>
                <p className="font-semibold">✦ Droits CEO</p>
                <p>• Accès complet à toutes les fonctionnalités</p>
                <p>• Peut créer, modifier et désactiver des comptes</p>
                <p>• Peut assigner des tâches à tous les membres</p>
              </>}
              {form.role === 'manager' && <>
                <p className="font-semibold">✦ Droits Manager</p>
                <p>• Peut assigner des tâches aux employés</p>
                <p>• Accès aux calendriers éditoriaux et de production</p>
                <p>• Ne peut pas gérer les comptes utilisateurs</p>
              </>}
              {form.role === 'employee' && <>
                <p className="font-semibold">✦ Droits Employé</p>
                <p>• Peut uniquement s'auto-assigner des tâches</p>
                <p>• Accès en lecture aux calendriers clients</p>
                <p>• Peut mettre à jour le statut de ses tâches</p>
              </>}
            </div>

            <div className="flex gap-3 pt-1">
              <Button onClick={saveUser} disabled={creating} className="flex-1">
                {creating ? 'Enregistrement...' : editUser ? 'Enregistrer' : 'Créer le compte'}
              </Button>
              <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Annuler
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ── Composant section organigramme ────────────────────────────────────────────
function OrgSection({
  title, subtitle, color, icon, users, currentUserId, onEdit, onToggle,
}: {
  title: string
  subtitle: string
  color: 'purple' | 'blue' | 'gray'
  icon: React.ReactNode
  users: User[]
  currentUserId: string
  onEdit: (u: User) => void
  onToggle: (id: string, active: boolean) => void
}) {
  const colorMap = {
    purple: { header: 'bg-purple-50 border-purple-200 text-purple-700', dot: 'bg-purple-400' },
    blue:   { header: 'bg-blue-50   border-blue-200   text-blue-700',   dot: 'bg-blue-400' },
    gray:   { header: 'bg-gray-50   border-gray-200   text-gray-600',   dot: 'bg-gray-400' },
  }
  const c = colorMap[color]

  return (
    <div className="space-y-3">
      {/* Titre section */}
      <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border w-fit ${c.header}`}>
        {icon}
        <span className="font-semibold text-sm">{title}</span>
        <span className="text-xs opacity-70">· {subtitle}</span>
        <span className="ml-1 text-xs font-bold">{users.length}</span>
      </div>

      {/* Grille des membres */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {users.map(u => (
          <div key={u.id}
            className={`bg-white rounded-xl border border-gray-200 p-4 ${!u.is_active ? 'opacity-50' : ''} hover:shadow-sm transition-shadow`}>
            <div className="flex items-start gap-3">
              <Avatar className="h-10 w-10 shrink-0">
                <AvatarImage src={u.avatar_url} />
                <AvatarFallback className={`text-sm font-semibold ${
                  u.role === 'ceo' ? 'bg-purple-100 text-purple-700' :
                  u.role === 'manager' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                }`}>{getInitials(u.full_name)}</AvatarFallback>
              </Avatar>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-sm font-semibold text-gray-900 truncate">{u.full_name}</p>
                  {u.id === currentUserId && (
                    <span className="text-xs text-blue-600 font-medium">(vous)</span>
                  )}
                </div>

                {/* Poste */}
                {u.job_title && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {JOB_TITLE_LABELS[u.job_title] || u.job_title}
                  </p>
                )}

                {/* Département */}
                {u.department && (
                  <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 mt-1">
                    {u.department}
                  </span>
                )}

                {/* Email */}
                <div className="flex items-center gap-1 mt-1.5 text-xs text-gray-400">
                  <Mail className="h-3 w-3" />{u.email}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
              <Badge variant={u.is_active ? 'success' : 'destructive'} className="text-xs">
                {u.is_active ? 'Actif' : 'Inactif'}
              </Badge>
              {u.id !== currentUserId && (
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={() => onEdit(u)}>
                    <Pencil className="h-3 w-3" />Modifier
                  </Button>
                  <Button
                    variant="ghost" size="sm"
                    className={`h-7 text-xs gap-1 ${u.is_active ? 'text-red-500 hover:text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'}`}
                    onClick={() => onToggle(u.id, u.is_active)}>
                    {u.is_active
                      ? <><UserX className="h-3 w-3" />Désactiver</>
                      : <><UserCheck className="h-3 w-3" />Réactiver</>}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
