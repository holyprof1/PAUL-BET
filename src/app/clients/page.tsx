'use client'
import { useEffect, useState } from 'react'
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { Client } from '@/types'
import { notifyAgency } from '@/lib/notifyAgency'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Building2, Calendar, Pencil, Trash2, MoreVertical, ArrowUpRight, FileText } from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import Link from 'next/link'
import { toast } from 'sonner'
import { motion } from 'framer-motion'

// Gradients inspirés du design uploadé
const GRADIENTS = [
  { from: '#4f6ef7', to: '#7c9ff5' },   // bleu
  { from: '#10b981', to: '#34d399' },   // vert
  { from: '#8b5cf6', to: '#a78bfa' },   // violet
  { from: '#f97316', to: '#fb923c' },   // orange
  { from: '#06b6d4', to: '#22d3ee' },   // cyan
  { from: '#ec4899', to: '#f472b6' },   // rose
  { from: '#f59e0b', to: '#fbbf24' },   // ambre
  { from: '#ef4444', to: '#f87171' },   // rouge
  { from: '#14b8a6', to: '#2dd4bf' },   // teal
  { from: '#6366f1', to: '#818cf8' },   // indigo
]

const COLORS = GRADIENTS.map(g => g.from)

function getGradient(color: string) {
  const match = GRADIENTS.find(g => g.from === color)
  return match ? `linear-gradient(135deg, ${match.from}, ${match.to})` : `linear-gradient(135deg, ${color}, ${color}cc)`
}

const EMPTY = { name: '', contact_name: '', contact_email: '', color: COLORS[0] }

export default function ClientsPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const [clients,    setClients]    = useState<Client[]>([])
  const [loading,    setLoading]    = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editClient, setEditClient] = useState<Client | null>(null)
  const [search,     setSearch]     = useState('')
  const [form,       setForm]       = useState(EMPTY)
  const [deleteConfirm, setDeleteConfirm] = useState<Client | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user || !agencyId) return
    getDocs(query(collection(db, COLLECTIONS.CLIENTS), where('agency_id', '==', agencyId))).then(snap => {
      setClients(snap.docs.map(d => convertDoc<Client>(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name)))
      setLoading(false)
    })
  }, [authLoading, agencyId])

  function openCreate() {
    setEditClient(null)
    setForm(EMPTY)
    setDialogOpen(true)
  }

  function openEdit(client: Client) {
    setEditClient(client)
    setForm({
      name: client.name,
      contact_name: client.contact_name || '',
      contact_email: client.contact_email || '',
      color: client.color || COLORS[0],
    })
    setDialogOpen(true)
  }

  async function saveClient() {
    if (!form.name.trim()) return toast.error('Nom requis')

    if (editClient) {
      // ── Mise à jour ──
      await updateDoc(doc(db, COLLECTIONS.CLIENTS, editClient.id), {
        name: form.name,
        contact_name: form.contact_name || null,
        contact_email: form.contact_email || null,
        color: form.color,
      })
      setClients(prev =>
        prev.map(c => c.id === editClient.id ? { ...c, ...form } : c)
            .sort((a, b) => a.name.localeCompare(b.name))
      )
      toast.success('Client mis à jour')
    } else {
      // ── Création ──
      const docRef = await addDoc(collection(db, COLLECTIONS.CLIENTS), {
        name: form.name,
        contact_name: form.contact_name || null,
        contact_email: form.contact_email || null,
        color: form.color,
        created_by: user!.id,
        agency_id: agencyId,
        created_at: serverTimestamp(),
      })
      const newC: Client = { id: docRef.id, ...form, created_at: new Date().toISOString(), created_by: user!.id }
      setClients(prev => [...prev, newC].sort((a, b) => a.name.localeCompare(b.name)))
      toast.success('Client créé')
      notifyAgency(agencyId!, {
        type: 'activity',
        title: '🏢 Nouveau client ajouté',
        message: `${user!.full_name} a ajouté le client "${form.name}".`,
        link: `/clients/${docRef.id}`,
        actor_name: user!.full_name,
        actor_uid: user!.id,
      })
    }

    setDialogOpen(false)
    setEditClient(null)
    setForm(EMPTY)
  }

  async function confirmDelete(client: Client) {
    await deleteDoc(doc(db, COLLECTIONS.CLIENTS, client.id))
    setClients(prev => prev.filter(c => c.id !== client.id))
    setDeleteConfirm(null)
    toast.success(`Client "${client.name}" supprimé`)
  }

  const filtered = clients.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()))

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  )

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clients</h1>
          <p className="text-gray-500 mt-1">
            {clients.length} client{clients.length > 1 ? 's' : ''}
          </p>
        </div>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={openCreate}
          className="btn-accent flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          Nouveau client
        </motion.button>
      </div>

      <Input
        placeholder="Rechercher un client..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {/* ── Grille ── */}
      {filtered.length === 0 ? (
        <div className="text-center py-20">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4"
            style={{ background: 'var(--bg-elevated)' }}>
            <Building2 className="h-7 w-7" style={{ color: 'var(--text-muted)' }} />
          </div>
          <p className="font-medium" style={{ color: 'var(--text-secondary)' }}>Aucun client pour l'instant</p>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>Cliquez sur "Nouveau client" pour commencer</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
          {filtered.map((client, i) => {
            const baseColor = client.color || COLORS[i % COLORS.length]
            // Fond pastel très doux : couleur à 12% d'opacité sur blanc
            const cardBg = `${baseColor}1e`
            const iconBg  = `${baseColor}30`
            return (
              <motion.div
                key={client.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
                whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.13)', transition: { duration: 0.2 } }}
                className="group relative rounded-2xl p-5 flex flex-col gap-4"
                style={{
                  background: cardBg,
                  border: `1.5px solid ${baseColor}28`,
                  boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
                  backdropFilter: 'blur(8px)',
                }}
              >
                {/* ── Ligne 1 : icônes + pin ── */}
                <div className="flex items-start justify-between">
                  <div className="flex gap-2">
                    {/* Icône Éditorial */}
                    <Link href={`/clients/${client.id}`}>
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-transform hover:scale-110"
                        style={{ background: iconBg }}>
                        <Calendar className="h-4 w-4" style={{ color: baseColor }} />
                      </div>
                    </Link>
                    {/* Icône Production */}
                    <Link href={`/clients/${client.id}/production`}>
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-transform hover:scale-110"
                        style={{ background: iconBg }}>
                        <FileText className="h-4 w-4" style={{ color: baseColor }} />
                      </div>
                    </Link>
                  </div>

                  {/* Menu ⋯ */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="w-7 h-7 rounded-full flex items-center justify-center opacity-40 group-hover:opacity-80 transition-opacity"
                        style={{ background: iconBg, border: 'none', color: baseColor }}>
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => openEdit(client)}>
                        <Pencil className="h-4 w-4 mr-2 text-gray-500" />Modifier
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setDeleteConfirm(client)}
                        className="text-red-600 focus:text-red-600 focus:bg-red-50">
                        <Trash2 className="h-4 w-4 mr-2" />Supprimer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* ── Ligne 2 : nom + contact ── */}
                <div className="flex-1">
                  <h3 className="font-bold text-lg leading-snug mb-1" style={{ color: 'var(--text-primary)' }}>
                    {client.name}
                  </h3>
                  <p className="text-sm leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                    {client.contact_name || '—'}
                    {client.contact_email ? ` · ${client.contact_email}` : ''}
                  </p>
                </div>

                {/* ── Ligne 3 : badge accès ── */}
                <div className="flex items-center justify-between">
                  <Link href={`/clients/${client.id}`}>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all hover:opacity-80"
                      style={{ background: iconBg, color: baseColor }}>
                      <ArrowUpRight className="h-3 w-3" />
                      Ouvrir
                    </div>
                  </Link>
                  {/* Pastille couleur */}
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: baseColor, opacity: 0.7 }} />
                </div>
              </motion.div>
            )
          })}

          {/* Carte "+ Nouveau client" */}
          <motion.button
            onClick={() => setDialogOpen(true)}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: filtered.length * 0.05, duration: 0.35 }}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className="rounded-2xl p-5 flex flex-col gap-4 text-left cursor-pointer"
            style={{
              border: '1.5px dashed var(--border-subtle)',
              background: 'var(--bg-surface)',
              boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
            }}
          >
            {/* Icône */}
            <div className="flex items-start justify-between">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: 'var(--accent-light)' }}>
                <Plus className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              </div>
              <div className="w-7 h-7 rounded-full" style={{ background: 'var(--bg-elevated)' }} />
            </div>
            {/* Texte */}
            <div className="flex-1">
              <h3 className="font-bold text-lg mb-1" style={{ color: 'var(--text-secondary)' }}>Nouveau client</h3>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Ajouter un client à votre espace de travail
              </p>
            </div>
            {/* Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold w-fit"
              style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}>
              <Plus className="h-3 w-3" />
              Ajouter
            </div>
          </motion.button>
        </div>
      )}

      {/* ── Dialog création / modification ── */}
      <Dialog open={dialogOpen} onOpenChange={open => { setDialogOpen(open); if (!open) { setEditClient(null); setForm(EMPTY) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editClient ? `Modifier — ${editClient.name}` : 'Nouveau client'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nom *</label>
              <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Nom du client" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nom du contact</label>
              <Input value={form.contact_name} onChange={e => setForm(p => ({ ...p, contact_name: e.target.value }))} placeholder="Prénom Nom" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email du contact</label>
              <Input type="email" value={form.contact_email} onChange={e => setForm(p => ({ ...p, contact_email: e.target.value }))} placeholder="contact@exemple.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Couleur</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(color => (
                  <button
                    key={color}
                    onClick={() => setForm(p => ({ ...p, color }))}
                    className={`w-8 h-8 rounded-full transition-transform ${form.color === color ? 'scale-125 ring-2 ring-offset-2 ring-gray-400' : 'hover:scale-110'}`}
                    style={{ backgroundColor: color }} />
                ))}
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <Button onClick={saveClient} className="flex-1">
                {editClient ? 'Enregistrer' : 'Créer'}
              </Button>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Dialog confirmation suppression ── */}
      <Dialog open={!!deleteConfirm} onOpenChange={open => { if (!open) setDeleteConfirm(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Supprimer ce client ?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 mt-1">
            Vous êtes sur le point de supprimer <span className="font-semibold">{deleteConfirm?.name}</span>.
            Cette action est irréversible. Les calendriers éditoriaux et de production associés seront conservés dans Firestore mais ne seront plus accessibles via ce client.
          </p>
          <div className="flex gap-3 mt-4">
            <Button variant="destructive" className="flex-1" onClick={() => deleteConfirm && confirmDelete(deleteConfirm)}>
              <Trash2 className="h-4 w-4 mr-2" />Supprimer définitivement
            </Button>
            <Button variant="outline" onClick={() => setDeleteConfirm(null)}>Annuler</Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  )
}
