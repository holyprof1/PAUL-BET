import React from 'react'
import {
  Document, Page, Text, View, StyleSheet,
} from '@react-pdf/renderer'
import type { EditorialPost, ProductionPost, Task, Client } from '@/types'

// ── Lookups ───────────────────────────────────────────────────────────────────
const FORMAT_NAMES: Record<string, string>  = { reel:'Reel', visuel:'Visuel', carrousel:'Carrousel', photo:'Photo', story:'Story' }
const PROD_STATUS:  Record<string, string>  = { en_cours:'En cours', en_retard:'En retard', termine:'Termine' }
const VALID_STATUS: Record<string, string>  = { en_cours:'En cours', valide:'Valide', rejete:'Rejete' }
const POST_STATUS:  Record<string, string>  = { en_attente:'En attente', poste:'Poste', non_poste:'Non poste' }
const TASK_STATUS:  Record<string, string>  = { todo:'A faire', in_progress:'En cours', done:'Termine', overdue:'En retard' }
const PROD_CLR:  Record<string, string> = { en_cours:'#f59e0b', en_retard:'#ef4444', termine:'#10b981' }
const VALID_CLR: Record<string, string> = { en_cours:'#f59e0b', valide:'#10b981', rejete:'#ef4444' }
const POST_CLR:  Record<string, string> = { en_attente:'#9ca3af', poste:'#10b981', non_poste:'#ef4444' }
const TASK_CLR:  Record<string, string> = { todo:'#6b7280', in_progress:'#3b82f6', done:'#10b981', overdue:'#ef4444' }

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  page: { backgroundColor:'#ffffff', fontFamily:'Helvetica', padding:0, flexDirection:'column' },
  // Cover
  coverBg: { flex:1, backgroundColor:'#1e293b', flexDirection:'column' },
  coverBody: { flex:1, justifyContent:'center', alignItems:'center', padding:60 },
  coverKicker: { fontSize:9, letterSpacing:3, color:'rgba(255,255,255,0.5)', marginBottom:16 },
  coverTitle: { fontSize:30, fontFamily:'Helvetica-Bold', color:'#ffffff', marginBottom:12, textAlign:'center' },
  coverClient: { fontSize:14, color:'rgba(255,255,255,0.7)', marginBottom:8 },
  coverRange: { fontSize:11, color:'rgba(255,255,255,0.5)', marginBottom:32 },
  coverDate: { fontSize:9, color:'rgba(255,255,255,0.35)' },
  // Section header
  sectionBar: { backgroundColor:'#f8fafc', borderBottomWidth:2, paddingHorizontal:32, paddingVertical:12, flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  sectionTitle: { fontSize:12, fontFamily:'Helvetica-Bold', color:'#0f172a', letterSpacing:0.5 },
  sectionSub: { fontSize:9, color:'#64748b' },
  // Body padding
  body: { paddingHorizontal:32, paddingTop:20, paddingBottom:16 },
  // Stat cards row
  statsRow: { flexDirection:'row', gap:12, marginBottom:24 },
  statCard: { flex:1, backgroundColor:'#f8fafc', borderRadius:8, padding:14, borderLeftWidth:3 },
  statNum: { fontSize:22, fontFamily:'Helvetica-Bold', color:'#0f172a', marginBottom:2 },
  statLbl: { fontSize:8, color:'#64748b', letterSpacing:0.5 },
  // Bar chart row
  barSection: { marginBottom:20 },
  barTitle: { fontSize:9, fontFamily:'Helvetica-Bold', color:'#374151', marginBottom:10, letterSpacing:0.5 },
  barRow: { flexDirection:'row', alignItems:'center', marginBottom:6 },
  barLabel: { width:90, fontSize:8.5, color:'#374151' },
  barTrack: { flex:1, height:10, backgroundColor:'#f1f5f9', borderRadius:5, marginHorizontal:8 },
  barFill: { height:10, borderRadius:5 },
  barCount: { width:32, fontSize:8, color:'#64748b', textAlign:'right' },
  // Table
  tableHeader: { flexDirection:'row', backgroundColor:'#f1f5f9', paddingHorizontal:8, paddingVertical:7, borderRadius:4, marginBottom:2 },
  tableRow: { flexDirection:'row', paddingHorizontal:8, paddingVertical:6, borderBottomWidth:1, borderBottomColor:'#f8fafc' },
  thCell: { fontSize:7.5, fontFamily:'Helvetica-Bold', color:'#64748b', letterSpacing:0.8 },
  tdCell: { fontSize:8.5, color:'#374151' },
  statusPill: { borderRadius:8, paddingHorizontal:6, paddingVertical:2, alignSelf:'flex-start' },
  statusText: { fontSize:7.5, fontFamily:'Helvetica-Bold' },
  // Footer
  footer: { flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingHorizontal:32, paddingVertical:10, borderTopWidth:1, borderTopColor:'#f1f5f9' },
  footerText: { fontSize:7.5, color:'#9ca3af' },
})

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(s: string) {
  if (!s) return '—'
  return new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day:'2-digit', month:'short', year:'numeric' })
}
function today() {
  return new Date().toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' })
}

// ── Bar chart ─────────────────────────────────────────────────────────────────
function BarChart({
  title, data, colors,
}: { title: string; data: Record<string, number>; colors: Record<string, string> }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0)
  if (total === 0) return null
  const entries = Object.entries(data).filter(([, n]) => n > 0)
  return (
    <View style={S.barSection}>
      <Text style={S.barTitle}>{title}</Text>
      {entries.map(([key, count]) => (
        <View key={key} style={S.barRow}>
          <Text style={S.barLabel}>{key}</Text>
          <View style={S.barTrack}>
            <View style={[S.barFill, {
              width: `${Math.max(4, (count / total) * 100)}%`,
              backgroundColor: colors[key.toLowerCase().replace(' ', '_')] || '#3b82f6',
            }]} />
          </View>
          <Text style={S.barCount}>{count}</Text>
        </View>
      ))}
    </View>
  )
}

// ── Status pill ───────────────────────────────────────────────────────────────
function Pill({ label, color }: { label: string; color: string }) {
  return (
    <View style={[S.statusPill, { backgroundColor: color + '20' }]}>
      <Text style={[S.statusText, { color }]}>{label}</Text>
    </View>
  )
}

// ── Footer ────────────────────────────────────────────────────────────────────
function PageFooter({ pageNum }: { pageNum: number }) {
  return (
    <View style={S.footer}>
      <Text style={S.footerText}>WTF Agency  ·  Rapport confidentiel</Text>
      <Text style={S.footerText}>Page {pageNum}  ·  Genere le {today()}</Text>
    </View>
  )
}

// ── Props ─────────────────────────────────────────────────────────────────────
export interface ReportData {
  clientName:      string
  startDate:       string   // YYYY-MM-DD
  endDate:         string   // YYYY-MM-DD
  editorialPosts:  EditorialPost[]
  productionPosts: ProductionPost[]
  tasks:           Task[]
  clients:         Client[]
}

// ── Main document ─────────────────────────────────────────────────────────────
export function ReportDocument({ data }: { data: ReportData }) {
  const { clientName, startDate, endDate, editorialPosts, productionPosts, tasks } = data

  const posts   = editorialPosts.filter(p => (p.type || 'post') === 'post')
  const stories = editorialPosts.filter(p => p.type === 'story')

  // ── Stats ──
  const byFormat: Record<string, number> = {}
  editorialPosts.forEach(p => { byFormat[FORMAT_NAMES[p.format] || p.format] = (byFormat[FORMAT_NAMES[p.format] || p.format] || 0) + 1 })

  const byProdStatus: Record<string, number> = {}
  productionPosts.forEach(p => { const k = PROD_STATUS[p.production_status] || p.production_status; byProdStatus[k] = (byProdStatus[k] || 0) + 1 })

  const byValidStatus: Record<string, number> = {}
  productionPosts.forEach(p => { const k = VALID_STATUS[p.validation_status] || p.validation_status; byValidStatus[k] = (byValidStatus[k] || 0) + 1 })

  const byPostStatus: Record<string, number> = {}
  productionPosts.forEach(p => { const k = POST_STATUS[p.post_status] || p.post_status; byPostStatus[k] = (byPostStatus[k] || 0) + 1 })

  const byTaskStatus: Record<string, number> = {}
  tasks.forEach(t => { const k = TASK_STATUS[t.status] || t.status; byTaskStatus[k] = (byTaskStatus[k] || 0) + 1 })

  const published = productionPosts.filter(p => p.post_status === 'poste').length

  const dateRange = `Du ${fmtDate(startDate)} au ${fmtDate(endDate)}`

  // Chunk production posts for tables (max 18 rows/page)
  function chunks<T>(arr: T[], size: number): T[][] {
    const result: T[][] = []
    for (let i = 0; i < arr.length; i += size) result.push(arr.slice(i, i + size))
    return result
  }
  const prodChunks = chunks(productionPosts, 18)
  const taskChunks = chunks(tasks, 20)

  let pageNum = 1

  return (
    <Document
      title={`Rapport de Performance - ${clientName} - ${dateRange}`}
      author="WTF Agency"
    >
      {/* ── Cover ── */}
      <Page size="A4" style={[S.page, { padding: 0 }]}>
        <View style={S.coverBg}>
          <View style={S.coverBody}>
            <Text style={S.coverKicker}>RAPPORT DE PERFORMANCE</Text>
            <Text style={S.coverTitle}>{clientName}</Text>
            <Text style={S.coverClient}>{dateRange}</Text>
            <Text style={S.coverRange}>
              {editorialPosts.length} publication{editorialPosts.length > 1 ? 's' : ''} ·{' '}
              {tasks.length} tache{tasks.length > 1 ? 's' : ''}
            </Text>
            <Text style={S.coverDate}>Genere le {today()}</Text>
          </View>
        </View>
      </Page>

      {/* ── Stats summary ── */}
      <Page size="A4" style={S.page}>
        <View style={[S.sectionBar, { borderBottomColor: '#1e293b' }]}>
          <Text style={S.sectionTitle}>RESUME EXECUTIF</Text>
          <Text style={S.sectionSub}>{dateRange}</Text>
        </View>
        <View style={S.body}>

          {/* Key metrics */}
          <View style={S.statsRow}>
            <View style={[S.statCard, { borderLeftColor: '#3b82f6' }]}>
              <Text style={S.statNum}>{posts.length}</Text>
              <Text style={S.statLbl}>POSTS</Text>
            </View>
            <View style={[S.statCard, { borderLeftColor: '#8b5cf6' }]}>
              <Text style={S.statNum}>{stories.length}</Text>
              <Text style={S.statLbl}>STORIES</Text>
            </View>
            <View style={[S.statCard, { borderLeftColor: '#10b981' }]}>
              <Text style={S.statNum}>{published}</Text>
              <Text style={S.statLbl}>PUBLIES</Text>
            </View>
            <View style={[S.statCard, { borderLeftColor: '#f59e0b' }]}>
              <Text style={S.statNum}>{tasks.length}</Text>
              <Text style={S.statLbl}>TACHES</Text>
            </View>
          </View>

          {/* Taux de publication */}
          {productionPosts.length > 0 && (
            <View style={{ marginBottom: 20 }}>
              <Text style={[S.barTitle, { marginBottom: 6 }]}>TAUX DE PUBLICATION</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={[S.barTrack, { flex: 1, height: 14 }]}>
                  <View style={[S.barFill, {
                    height: 14, backgroundColor: '#10b981',
                    width: `${Math.round((published / productionPosts.length) * 100)}%`,
                  }]} />
                </View>
                <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', color: '#10b981', marginLeft: 10 }}>
                  {Math.round((published / productionPosts.length) * 100)}%
                </Text>
              </View>
            </View>
          )}

          {/* Bar charts */}
          {Object.keys(byFormat).length > 0 && (
            <BarChart title="REPARTITION PAR FORMAT" data={byFormat}
              colors={{ Reel:'#10b981', Visuel:'#3b82f6', Carrousel:'#ec4899', Photo:'#f59e0b', Story:'#8b5cf6' }} />
          )}
          {Object.keys(byProdStatus).length > 0 && (
            <BarChart title="STATUT DE PRODUCTION" data={byProdStatus}
              colors={{ Termine:'#10b981', 'En cours':'#f59e0b', 'En retard':'#ef4444' }} />
          )}
          {Object.keys(byValidStatus).length > 0 && (
            <BarChart title="STATUT DE VALIDATION" data={byValidStatus}
              colors={{ Valide:'#10b981', 'En cours':'#f59e0b', Rejete:'#ef4444' }} />
          )}
          {Object.keys(byPostStatus).length > 0 && (
            <BarChart title="STATUT DE PUBLICATION" data={byPostStatus}
              colors={{ Poste:'#10b981', 'En attente':'#9ca3af', 'Non poste':'#ef4444' }} />
          )}
        </View>
        <PageFooter pageNum={++pageNum} />
      </Page>

      {/* ── Production posts table ── */}
      {prodChunks.map((chunk, ci) => (
        <Page key={`prod-${ci}`} size="A4" style={S.page}>
          <View style={[S.sectionBar, { borderBottomColor: '#3b82f6' }]}>
            <Text style={S.sectionTitle}>DETAIL DES PUBLICATIONS</Text>
            <Text style={S.sectionSub}>{productionPosts.length} element{productionPosts.length > 1 ? 's' : ''}</Text>
          </View>
          <View style={[S.body, { flex: 1 }]}>
            {/* Header */}
            <View style={S.tableHeader}>
              <Text style={[S.thCell, { width: 28 }]}>#</Text>
              <Text style={[S.thCell, { flex: 2 }]}>TITRE</Text>
              <Text style={[S.thCell, { width: 70 }]}>DATE</Text>
              <Text style={[S.thCell, { width: 60 }]}>FORMAT</Text>
              <Text style={[S.thCell, { width: 68 }]}>PRODUCTION</Text>
              <Text style={[S.thCell, { width: 68 }]}>VALIDATION</Text>
              <Text style={[S.thCell, { width: 60 }]}>PUBLIE</Text>
            </View>
            {chunk.map(pp => {
              const ep = editorialPosts.find(e => e.id === pp.editorial_post_id)
              return (
                <View key={pp.id} style={S.tableRow}>
                  <Text style={[S.tdCell, { width: 28 }]}>#{pp.post_number}</Text>
                  <Text style={[S.tdCell, { flex: 2 }]}>{pp.title}</Text>
                  <Text style={[S.tdCell, { width: 70, fontSize: 8 }]}>{fmtDate(pp.post_date)}</Text>
                  <Text style={[S.tdCell, { width: 60, fontSize: 8, color: '#6b7280' }]}>{FORMAT_NAMES[pp.format] || pp.format}</Text>
                  <View style={{ width: 68 }}>
                    <Pill label={PROD_STATUS[pp.production_status] || pp.production_status} color={PROD_CLR[pp.production_status] || '#6b7280'} />
                  </View>
                  <View style={{ width: 68 }}>
                    <Pill label={VALID_STATUS[pp.validation_status] || pp.validation_status} color={VALID_CLR[pp.validation_status] || '#6b7280'} />
                  </View>
                  <View style={{ width: 60 }}>
                    <Pill label={POST_STATUS[pp.post_status] || pp.post_status} color={POST_CLR[pp.post_status] || '#6b7280'} />
                  </View>
                </View>
              )
            })}
          </View>
          <PageFooter pageNum={++pageNum} />
        </Page>
      ))}

      {/* ── Tasks table ── */}
      {tasks.length > 0 && taskChunks.map((chunk, ci) => (
        <Page key={`tasks-${ci}`} size="A4" style={S.page}>
          <View style={[S.sectionBar, { borderBottomColor: '#8b5cf6' }]}>
            <Text style={S.sectionTitle}>TACHES DE LA PERIODE</Text>
            <Text style={S.sectionSub}>{tasks.length} tache{tasks.length > 1 ? 's' : ''}</Text>
          </View>
          <View style={[S.body, { flex: 1 }]}>
            <View style={S.tableHeader}>
              <Text style={[S.thCell, { flex: 2 }]}>TITRE</Text>
              <Text style={[S.thCell, { width: 90 }]}>ASSIGNE A</Text>
              <Text style={[S.thCell, { width: 58 }]}>PRIORITE</Text>
              <Text style={[S.thCell, { width: 70 }]}>STATUT</Text>
              <Text style={[S.thCell, { width: 75 }]}>ECHEANCE</Text>
            </View>
            {chunk.map(task => (
              <View key={task.id} style={S.tableRow}>
                <Text style={[S.tdCell, { flex: 2 }]}>{task.title}</Text>
                <Text style={[S.tdCell, { width: 90, fontSize: 8 }]}>{task.assigned_user?.full_name || '—'}</Text>
                <Text style={[S.tdCell, { width: 58, fontSize: 8, textTransform: 'capitalize' }]}>{task.priority}</Text>
                <View style={{ width: 70 }}>
                  <Pill label={TASK_STATUS[task.status] || task.status} color={TASK_CLR[task.status] || '#6b7280'} />
                </View>
                <Text style={[S.tdCell, { width: 75, fontSize: 8 }]}>{task.due_date ? fmtDate(task.due_date) : '—'}</Text>
              </View>
            ))}
          </View>
          <PageFooter pageNum={++pageNum} />
        </Page>
      ))}
    </Document>
  )
}
