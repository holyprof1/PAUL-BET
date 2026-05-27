'use client'
import { useEffect, useState } from 'react'
import {
  collection, query, getDocs, where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Client, EditorialPost, ProductionPost, Task } from '@/types'
import { FileDown, BarChart2, CheckCircle2, Clock, AlertCircle, TrendingUp, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { FORMAT_LABELS, cn } from '@/lib/utils'

// ── Lookups ───────────────────────────────────────────────────────────────────
const PROD_LABELS:  Record<string, string> = { en_cours:'En cours', en_retard:'En retard', termine:'Terminé' }
const VALID_LABELS: Record<string, string> = { en_cours:'En cours', valide:'Validé', rejete:'Rejeté' }
const POST_LABELS:  Record<string, string> = { en_attente:'En attente', poste:'Posté', non_poste:'Non posté' }
const PROD_COLORS:  Record<string, string> = { en_cours:'bg-yellow-100 text-yellow-700', en_retard:'bg-red-100 text-red-700', termine:'bg-green-100 text-green-700' }
const VALID_COLORS: Record<string, string> = { en_cours:'bg-yellow-100 text-yellow-700', valide:'bg-green-100 text-green-700', rejete:'bg-red-100 text-red-700' }
const POST_COLORS:  Record<string, string> = { en_attente:'bg-gray-100 text-gray-600', poste:'bg-green-100 text-green-700', non_poste:'bg-red-100 text-red-700' }
const FORMAT_COLORS: Record<string, string> = { reel:'#10b981', visuel:'#3b82f6', carrousel:'#ec4899', photo:'#f59e0b', story:'#8b5cf6' }

function today() { return new Date().toISOString().slice(0, 10) }
function monthAgo() {
  const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 10)
}
function fmtDate(s: string) {
  return new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, icon: Icon, color }: { label: string; value: number; icon: React.ElementType; color: string }) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4`}>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        <p className="text-xs text-gray-500 mt-0.5">{label}</p>
      </div>
    </div>
  )
}

// ── Mini bar chart ────────────────────────────────────────────────────────────
function BarChart({ title, data, colorMap }: {
  title: string
  data: Record<string, number>
  colorMap: Record<string, string>
}) {
  const total = Object.values(data).reduce((a, b) => a + b, 0)
  if (total === 0) return null
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">{title}</p>
      <div className="space-y-2">
        {Object.entries(data).filter(([, n]) => n > 0).map(([key, count]) => (
          <div key={key} className="flex items-center gap-3">
            <span className="text-xs text-gray-600 w-24 shrink-0 truncate">{key}</span>
            <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-2 rounded-full transition-all"
                style={{ width: `${(count / total) * 100}%`, backgroundColor: colorMap[key] || '#3b82f6' }}
              />
            </div>
            <span className="text-xs font-semibold text-gray-700 w-6 text-right">{count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function ReportsPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()

  const [clients,     setClients]     = useState<Client[]>([])
  const [selectedClient, setSelectedClient] = useState<string>('all')
  const [startDate,   setStartDate]   = useState(monthAgo)
  const [endDate,     setEndDate]     = useState(today)

  const [editPosts,   setEditPosts]   = useState<EditorialPost[]>([])
  const [prodPosts,   setProdPosts]   = useState<ProductionPost[]>([])
  const [tasks,       setTasks]       = useState<Task[]>([])
  const [loaded,      setLoaded]      = useState(false)
  const [loading,     setLoading]     = useState(false)
  const [exporting,   setExporting]   = useState(false)

  // Load clients list
  useEffect(() => {
    if (authLoading || !user || !agencyId) return
    getDocs(query(collection(db, COLLECTIONS.CLIENTS), where('agency_id', '==', agencyId))).then(snap => {
      setClients(snap.docs.map(d => convertDoc<Client>(d.id, d.data())))
    })
  }, [authLoading, agencyId])

  // ── Load report data ────────────────────────────────────────────────────────
  async function loadReport() {
    if (!startDate || !endDate) return toast.error('Sélectionnez une plage de dates')
    if (startDate > endDate) return toast.error('La date de début doit être avant la date de fin')
    setLoading(true)
    setLoaded(false)

    try {
      // Query editorial posts in date range
      if (!agencyId) return
      let epSnap = await getDocs(query(
        collection(db, COLLECTIONS.EDITORIAL_POSTS),
        where('agency_id', '==', agencyId),
        where('post_date', '>=', startDate),
        where('post_date', '<=', endDate),
      ))
      let eps = epSnap.docs.map(d => convertDoc<EditorialPost>(d.id, d.data()))
      if (selectedClient !== 'all') {
        eps = eps.filter(p => p.client_id === selectedClient)
      }
      setEditPosts(eps)

      // Query production posts
      let ppSnap = await getDocs(query(
        collection(db, COLLECTIONS.PRODUCTION_POSTS),
        where('agency_id', '==', agencyId),
        where('post_date', '>=', startDate),
        where('post_date', '<=', endDate),
      ))
      let pps = ppSnap.docs.map(d => convertDoc<ProductionPost>(d.id, d.data()))
      if (selectedClient !== 'all') {
        pps = pps.filter(p => p.client_id === selectedClient)
      }
      setProdPosts(pps)

      // Query tasks (by due_date)
      let tSnap = await getDocs(query(
        collection(db, COLLECTIONS.TASKS),
        where('agency_id', '==', agencyId),
        where('due_date', '>=', startDate),
        where('due_date', '<=', endDate),
      ))
      let ts = tSnap.docs.map(d => convertDoc<Task>(d.id, d.data()))
      // Load assigned users for tasks
      const userIds = [...new Set(ts.map(t => t.assigned_to).filter(Boolean))]
      if (userIds.length > 0) {
        const userSnap = await getDocs(query(collection(db, COLLECTIONS.USERS), where('agency_id', '==', agencyId)))
        const usersMap = Object.fromEntries(userSnap.docs.map(d => [d.id, d.data()]))
        ts = ts.map(t => ({
          ...t,
          assigned_user: t.assigned_to ? { full_name: usersMap[t.assigned_to]?.full_name || '—' } as any : undefined,
        }))
      }
      setTasks(ts)
      setLoaded(true)
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors du chargement')
    } finally {
      setLoading(false)
    }
  }

  // ── Export PDF ──────────────────────────────────────────────────────────────
  async function exportPDF() {
    if (!loaded) return
    setExporting(true)
    try {
      const [{ pdf }, { ReportDocument }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('@/components/pdf/ReportDocument'),
      ])
      const clientName = selectedClient === 'all'
        ? 'Tous les clients'
        : clients.find(c => c.id === selectedClient)?.name || 'Rapport'

      const blob = await pdf(
        // @ts-ignore
        <ReportDocument data={{
          clientName,
          startDate,
          endDate,
          editorialPosts: editPosts,
          productionPosts: prodPosts,
          tasks,
          clients,
        }} />
      ).toBlob()

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rapport-${clientName.toLowerCase().replace(/\s+/g, '-')}-${startDate}-${endDate}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('PDF téléchargé ✅')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de la génération du PDF')
    } finally {
      setExporting(false)
    }
  }

  // ── Computed stats ──────────────────────────────────────────────────────────
  const posts   = editPosts.filter(p => (p.type || 'post') === 'post')
  const stories = editPosts.filter(p => p.type === 'story')
  const published = prodPosts.filter(p => p.post_status === 'poste').length
  const tasksDone = tasks.filter(t => t.status === 'done').length

  const byFormat: Record<string, number> = {}
  editPosts.forEach(p => {
    const k = FORMAT_LABELS[p.format] || p.format
    byFormat[k] = (byFormat[k] || 0) + 1
  })
  const byFormatColors: Record<string, string> = {}
  editPosts.forEach(p => { byFormatColors[FORMAT_LABELS[p.format] || p.format] = FORMAT_COLORS[p.format] || '#6b7280' })

  const byProdStatus: Record<string, number> = {}
  prodPosts.forEach(p => { const k = PROD_LABELS[p.production_status] || p.production_status; byProdStatus[k] = (byProdStatus[k] || 0) + 1 })

  const byValidStatus: Record<string, number> = {}
  prodPosts.forEach(p => { const k = VALID_LABELS[p.validation_status] || p.validation_status; byValidStatus[k] = (byValidStatus[k] || 0) + 1 })

  const byPostStatus: Record<string, number> = {}
  prodPosts.forEach(p => { const k = POST_LABELS[p.post_status] || p.post_status; byPostStatus[k] = (byPostStatus[k] || 0) + 1 })

  const prodRate = prodPosts.length > 0 ? Math.round((published / prodPosts.length) * 100) : 0

  return (
    <AppLayout>
      <div className="space-y-6 max-w-6xl">

        {/* ── Header ── */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Rapports</h1>
            <p className="text-gray-500 text-sm mt-0.5">Analysez les performances sur une période donnée</p>
          </div>
          {loaded && (
            <Button onClick={exportPDF} disabled={exporting} className="bg-gray-900 hover:bg-gray-800">
              <FileDown className="h-4 w-4 mr-2" />
              {exporting ? 'Génération…' : 'Exporter PDF'}
            </Button>
          )}
        </div>

        {/* ── Filters ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm font-semibold text-gray-700 mb-4">Paramètres du rapport</p>
          <div className="flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Client</label>
              <Select value={selectedClient} onValueChange={setSelectedClient}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les clients</SelectItem>
                  {clients.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Du</label>
              <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-40" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Au</label>
              <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-40" />
            </div>
            <Button onClick={loadReport} disabled={loading}>
              {loading ? (
                <><span className="animate-spin mr-2">⏳</span>Chargement…</>
              ) : (
                <><BarChart2 className="h-4 w-4 mr-2" />Générer le rapport</>
              )}
            </Button>
          </div>
        </div>

        {/* ── Results ── */}
        {!loaded && !loading && (
          <div className="text-center py-20 bg-white rounded-xl border border-gray-200">
            <BarChart2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-400 font-medium">Configurez les filtres et cliquez sur "Générer le rapport"</p>
          </div>
        )}

        {loaded && (
          <div className="space-y-6">

            {/* ── Stat cards ── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Posts" value={posts.length} icon={FileText} color="bg-blue-50 text-blue-600" />
              <StatCard label="Stories" value={stories.length} icon={TrendingUp} color="bg-purple-50 text-purple-600" />
              <StatCard label="Publications postées" value={published} icon={CheckCircle2} color="bg-green-50 text-green-600" />
              <StatCard label="Tâches sur la période" value={tasks.length} icon={Clock} color="bg-amber-50 text-amber-600" />
            </div>

            {/* ── Taux de publication ── */}
            {prodPosts.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold text-gray-700">Taux de publication</p>
                  <span className={`text-xl font-bold ${prodRate >= 80 ? 'text-green-600' : prodRate >= 50 ? 'text-amber-600' : 'text-red-500'}`}>
                    {prodRate}%
                  </span>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-3 rounded-full transition-all ${prodRate >= 80 ? 'bg-green-500' : prodRate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                    style={{ width: `${prodRate}%` }}
                  />
                </div>
                <p className="text-xs text-gray-400 mt-2">{published} posté{published > 1 ? 's' : ''} sur {prodPosts.length} prévus</p>
              </div>
            )}

            {/* ── Charts row ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {Object.keys(byFormat).length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <BarChart title="Par format" data={byFormat} colorMap={byFormatColors} />
                </div>
              )}
              {Object.keys(byProdStatus).length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <BarChart title="Production" data={byProdStatus}
                    colorMap={{ 'Terminé':'#10b981', 'En cours':'#f59e0b', 'En retard':'#ef4444' }} />
                </div>
              )}
              {Object.keys(byValidStatus).length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <BarChart title="Validation" data={byValidStatus}
                    colorMap={{ 'Validé':'#10b981', 'En cours':'#f59e0b', 'Rejeté':'#ef4444' }} />
                </div>
              )}
              {Object.keys(byPostStatus).length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <BarChart title="Publication" data={byPostStatus}
                    colorMap={{ 'Posté':'#10b981', 'En attente':'#9ca3af', 'Non posté':'#ef4444' }} />
                </div>
              )}
            </div>

            {/* ── Productions table ── */}
            {prodPosts.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                  <p className="font-semibold text-gray-900">Publications de la période</p>
                  <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">{prodPosts.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px]">
                    <thead>
                      <tr className="bg-gray-50 text-left">
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-10">#</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Titre</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Date</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-20">Format</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Production</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Validation</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Publié</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {prodPosts.map(pp => (
                        <tr key={pp.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm font-bold text-gray-600">#{pp.post_number}</td>
                          <td className="px-4 py-3 text-sm text-gray-900 font-medium">{pp.title}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{fmtDate(pp.post_date)}</td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-semibold px-2 py-1 rounded-full"
                              style={{ backgroundColor: (FORMAT_COLORS[pp.format] || '#6b7280') + '20', color: FORMAT_COLORS[pp.format] || '#6b7280' }}>
                              {FORMAT_LABELS[pp.format] || pp.format}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${PROD_COLORS[pp.production_status] || 'bg-gray-100 text-gray-600'}`}>
                              {PROD_LABELS[pp.production_status] || pp.production_status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${VALID_COLORS[pp.validation_status] || 'bg-gray-100 text-gray-600'}`}>
                              {VALID_LABELS[pp.validation_status] || pp.validation_status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${POST_COLORS[pp.post_status] || 'bg-gray-100 text-gray-600'}`}>
                              {POST_LABELS[pp.post_status] || pp.post_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── Tasks table ── */}
            {tasks.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                  <p className="font-semibold text-gray-900">Tâches de la période</p>
                  <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">{tasks.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px]">
                    <thead>
                      <tr className="bg-gray-50 text-left">
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Titre</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Assigné à</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-24">Priorité</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Statut</th>
                        <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-28">Échéance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {tasks.map(t => (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm text-gray-900 font-medium">{t.title}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{t.assigned_user?.full_name || '—'}</td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              'text-xs font-medium px-2.5 py-1 rounded-full capitalize',
                              t.priority === 'urgent' ? 'bg-red-100 text-red-700' :
                              t.priority === 'high' ? 'bg-orange-100 text-orange-700' :
                              t.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-gray-100 text-gray-600'
                            )}>{t.priority}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              'text-xs font-medium px-2.5 py-1 rounded-full',
                              t.status === 'done' ? 'bg-green-100 text-green-700' :
                              t.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                              t.status === 'overdue' ? 'bg-red-100 text-red-700' :
                              'bg-gray-100 text-gray-600'
                            )}>
                              {t.status === 'done' ? 'Terminé' : t.status === 'in_progress' ? 'En cours' : t.status === 'overdue' ? 'En retard' : 'À faire'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500">{t.due_date ? fmtDate(t.due_date) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {editPosts.length === 0 && prodPosts.length === 0 && tasks.length === 0 && (
              <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
                <AlertCircle className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-400 font-medium">Aucune donnée sur cette période</p>
              </div>
            )}

          </div>
        )}
      </div>
    </AppLayout>
  )
}
