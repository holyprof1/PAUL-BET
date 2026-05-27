import React from 'react'
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer'
import type { NoteSession, Note } from '@/types'
import type { SmartTask } from '@/lib/utils'

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  page: { backgroundColor: '#ffffff', fontFamily: 'Helvetica', padding: 0, flexDirection: 'column' },

  // ── Cover ─────────────────────────────────────────────────────────────────
  coverBg:     { flex: 1, backgroundColor: '#0f172a', flexDirection: 'column' },
  coverAccent: { height: 6, backgroundColor: '#4f6ef7' },
  coverBody:   { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 60 },
  coverEyebrow:{ fontSize: 9, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 18, textTransform: 'uppercase' },
  coverTitle:  { fontSize: 28, fontFamily: 'Helvetica-Bold', color: '#ffffff', marginBottom: 14, textAlign: 'center', lineHeight: 1.3 },
  coverDate:   { fontSize: 11, color: 'rgba(255,255,255,0.55)', marginBottom: 6 },
  coverStats:  { flexDirection: 'row', gap: 24, marginTop: 36 },
  statBox:     { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.07)' },
  statNum:     { fontSize: 22, fontFamily: 'Helvetica-Bold', color: '#4f6ef7', marginBottom: 4 },
  statLabel:   { fontSize: 8, color: 'rgba(255,255,255,0.45)', letterSpacing: 1 },
  coverFooter: { paddingHorizontal: 40, paddingBottom: 24, flexDirection: 'row', justifyContent: 'space-between' },
  coverFooterTxt: { fontSize: 8, color: 'rgba(255,255,255,0.25)' },

  // ── Page layout ───────────────────────────────────────────────────────────
  pageHeader:   { backgroundColor: '#f8fafc', borderBottomWidth: 2, borderBottomColor: '#e2e8f0', paddingHorizontal: 36, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageHeaderTitle: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#0f172a', letterSpacing: 0.5 },
  pageHeaderSub: { fontSize: 8, color: '#94a3b8' },
  body:         { paddingHorizontal: 36, paddingTop: 22, paddingBottom: 20 },
  footer:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 36, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  footerText:   { fontSize: 7.5, color: '#94a3b8' },

  // ── Section title ─────────────────────────────────────────────────────────
  sectionTitle: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: '#0f172a', marginBottom: 14, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  sectionSpacer:{ marginTop: 28 },

  // ── Note card ─────────────────────────────────────────────────────────────
  noteCard:      { marginBottom: 14, flexDirection: 'row', gap: 12 },
  noteAvatar:    { width: 28, height: 28, borderRadius: 6, backgroundColor: '#4f6ef7', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  noteAvatarTxt: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#ffffff' },
  noteBody:      { flex: 1 },
  noteMeta:      { flexDirection: 'row', gap: 8, marginBottom: 4, alignItems: 'center' },
  noteAuthor:    { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#1e293b' },
  noteTime:      { fontSize: 8, color: '#94a3b8' },
  noteBubble:    { backgroundColor: '#f8fafc', borderRadius: 8, padding: 10, borderLeftWidth: 3, borderLeftColor: '#e2e8f0' },
  noteBubbleSelf:{ backgroundColor: '#eff6ff', borderRadius: 8, padding: 10, borderLeftWidth: 3, borderLeftColor: '#4f6ef7' },
  noteContent:   { fontSize: 9.5, color: '#374151', lineHeight: 1.55 },

  // ── Task row ──────────────────────────────────────────────────────────────
  taskRow:     { flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', alignItems: 'flex-start', gap: 8 },
  taskRowAlt:  { backgroundColor: '#f8fafc' },
  taskType:    { width: 68, flexShrink: 0 },
  taskTypePill:{ borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  taskTypeTxt: { fontSize: 7.5, fontFamily: 'Helvetica-Bold' },
  taskTitle:   { flex: 1, fontSize: 9, color: '#1e293b', lineHeight: 1.4 },
  taskDate:    { width: 70, fontSize: 8, color: '#64748b', textAlign: 'right' },
  taskPrio:    { width: 52, fontSize: 7.5, textAlign: 'right' },
  tableHeader: { flexDirection: 'row', backgroundColor: '#1e293b', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 4, marginBottom: 2 },
  thTxt:       { fontSize: 7.5, fontFamily: 'Helvetica-Bold', color: '#ffffff', letterSpacing: 0.5 },

  // ── Participants ──────────────────────────────────────────────────────────
  participantRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', gap: 10 },
  participantDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4f6ef7' },
  participantName:{ fontSize: 10, color: '#1e293b' },
  participantCount:{ fontSize: 9, color: '#94a3b8' },
})

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(s: string) {
  if (!s) return '—'
  try { return new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) }
  catch { return s }
}
function fmtTime(s: string) {
  if (!s) return ''
  try { return new Date(s).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) }
  catch { return '' }
}
function initials(name: string) {
  return name.split(' ').map(n => n[0] || '').join('').toUpperCase().slice(0, 2)
}
function todayFr() {
  return new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

const TYPE_CFG: Record<string, { label: string; bg: string; color: string }> = {
  task:     { label: 'Tâche',    bg: '#eff6ff', color: '#1d4ed8' },
  meeting:  { label: 'Réunion',  bg: '#f5f3ff', color: '#6d28d9' },
  reminder: { label: 'Rappel',   bg: '#fffbeb', color: '#92400e' },
  deadline: { label: 'Deadline', bg: '#fff1f2', color: '#9f1239' },
}
const PRIO_CLR: Record<string, string> = {
  urgent: '#dc2626', high: '#ea580c', medium: '#2563eb', low: '#16a34a',
}
const PRIO_LABEL: Record<string, string> = {
  urgent: 'Urgent', high: 'Haute', medium: 'Moyenne', low: 'Basse',
}

// ── Page header / footer ──────────────────────────────────────────────────────
function PageHeader({ sessionTitle, pageLabel }: { sessionTitle: string; pageLabel: string }) {
  return (
    <View style={S.pageHeader} fixed>
      <Text style={S.pageHeaderTitle}>{sessionTitle}</Text>
      <Text style={S.pageHeaderSub}>{pageLabel}</Text>
    </View>
  )
}
function PageFooter({ sessionTitle }: { sessionTitle: string }) {
  return (
    <View style={S.footer} fixed>
      <Text style={S.footerText}>WTF Agency — Rapport de réunion</Text>
      <Text style={S.footerText} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      <Text style={S.footerText}>{todayFr()}</Text>
    </View>
  )
}

// ── Main document ─────────────────────────────────────────────────────────────
interface Props {
  session:       NoteSession
  notes:         Note[]
  detectedTasks: SmartTask[]
  creatorName?:  string
}

export function MeetingReportDocument({ session, notes, detectedTasks, creatorName }: Props) {
  // Participants uniques
  const participantMap: Record<string, { name: string; count: number }> = {}
  for (const n of notes) {
    if (!n.user?.full_name) continue
    const id = n.created_by
    if (!participantMap[id]) participantMap[id] = { name: n.user.full_name, count: 0 }
    participantMap[id].count++
  }
  const participants = Object.values(participantMap).sort((a, b) => b.count - a.count)

  return (
    <Document title={`Rapport — ${session.title}`} author="WTF Agency">

      {/* ══ PAGE 1 : COUVERTURE ══════════════════════════════════════════════ */}
      <Page size="A4" style={S.page}>
        <View style={S.coverBg}>
          <View style={S.coverAccent} />
          <View style={S.coverBody}>
            <Text style={S.coverEyebrow}>Rapport de réunion</Text>
            <Text style={S.coverTitle}>{session.title}</Text>
            <Text style={S.coverDate}>{fmtDate(session.date)}</Text>
            {creatorName && (
              <Text style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>
                Créé par {creatorName}
              </Text>
            )}

            <View style={S.coverStats}>
              <View style={S.statBox}>
                <Text style={S.statNum}>{notes.length}</Text>
                <Text style={S.statLabel}>NOTES</Text>
              </View>
              <View style={S.statBox}>
                <Text style={S.statNum}>{participants.length}</Text>
                <Text style={S.statLabel}>PARTICIPANTS</Text>
              </View>
              <View style={S.statBox}>
                <Text style={S.statNum}>{detectedTasks.length}</Text>
                <Text style={S.statLabel}>ACTIONS</Text>
              </View>
            </View>
          </View>

          <View style={S.coverFooter}>
            <Text style={S.coverFooterTxt}>WTF Agency — Confidentiel</Text>
            <Text style={S.coverFooterTxt}>Généré le {todayFr()}</Text>
          </View>
        </View>
      </Page>

      {/* ══ PAGE 2 : PARTICIPANTS + RÉSUMÉ ══════════════════════════════════ */}
      <Page size="A4" style={S.page}>
        <PageHeader sessionTitle={session.title} pageLabel="Participants & résumé" />
        <View style={S.body}>
          <Text style={S.sectionTitle}>Participants ({participants.length})</Text>

          {participants.length === 0 ? (
            <Text style={{ fontSize: 9, color: '#94a3b8' }}>Aucun participant enregistré.</Text>
          ) : participants.map((p, i) => (
            <View key={i} style={S.participantRow}>
              <View style={S.participantDot} />
              <Text style={S.participantName}>{p.name}</Text>
              <Text style={S.participantCount}>{p.count} message{p.count > 1 ? 's' : ''}</Text>
            </View>
          ))}

          {/* Actions détectées (résumé) */}
          {detectedTasks.length > 0 && (
            <View style={S.sectionSpacer}>
              <Text style={S.sectionTitle}>Actions détectées ({detectedTasks.length})</Text>

              {/* Table header */}
              <View style={S.tableHeader}>
                <Text style={[S.thTxt, { width: 72 }]}>TYPE</Text>
                <Text style={[S.thTxt, { flex: 1 }]}>INTITULÉ</Text>
                <Text style={[S.thTxt, { width: 72, textAlign: 'right' }]}>DATE</Text>
                <Text style={[S.thTxt, { width: 36, textAlign: 'right' }]}>HEURE</Text>
                <Text style={[S.thTxt, { width: 52, textAlign: 'right' }]}>PRIORITÉ</Text>
              </View>

              {detectedTasks.map((t, i) => {
                const tc = TYPE_CFG[t.type] || TYPE_CFG.task
                return (
                  <View key={i} style={[S.taskRow, i % 2 === 1 ? S.taskRowAlt : {}]}>
                    {/* Type pill */}
                    <View style={[{ width: 72 }]}>
                      <View style={[S.taskTypePill, { backgroundColor: tc.bg }]}>
                        <Text style={[S.taskTypeTxt, { color: tc.color }]}>{tc.label}</Text>
                      </View>
                    </View>
                    <Text style={S.taskTitle}>{t.title}</Text>
                    <Text style={S.taskDate}>{t.due_date || '—'}</Text>
                    <Text style={[S.taskDate, { width: 36 }]}>{t.due_time || '—'}</Text>
                    <Text style={[S.taskPrio, { color: PRIO_CLR[t.priority] || '#64748b' }]}>
                      {PRIO_LABEL[t.priority] || t.priority}
                    </Text>
                  </View>
                )
              })}
            </View>
          )}
        </View>
        <PageFooter sessionTitle={session.title} />
      </Page>

      {/* ══ PAGE(S) 3+ : NOTES ═══════════════════════════════════════════════ */}
      <Page size="A4" style={S.page}>
        <PageHeader sessionTitle={session.title} pageLabel="Notes de la session" />
        <View style={S.body}>
          <Text style={S.sectionTitle}>Notes chronologiques ({notes.length})</Text>

          {notes.length === 0 && (
            <Text style={{ fontSize: 9, color: '#94a3b8' }}>Aucune note dans cette session.</Text>
          )}

          {notes.map((note, i) => {
            const name   = note.user?.full_name || 'Inconnu'
            const bubble = i % 3 === 0 ? S.noteBubbleSelf : S.noteBubble
            return (
              <View key={note.id} style={S.noteCard} wrap={false}>
                {/* Avatar */}
                <View style={[S.noteAvatar, { backgroundColor: i % 2 === 0 ? '#4f6ef7' : '#7c3aed' }]}>
                  <Text style={S.noteAvatarTxt}>{initials(name)}</Text>
                </View>

                {/* Contenu */}
                <View style={S.noteBody}>
                  <View style={S.noteMeta}>
                    <Text style={S.noteAuthor}>{name}</Text>
                    {note.created_at && (
                      <Text style={S.noteTime}>
                        {fmtDate(note.created_at)} {fmtTime(note.created_at)}
                      </Text>
                    )}
                  </View>
                  <View style={bubble}>
                    <Text style={S.noteContent}>{note.content}</Text>
                  </View>
                </View>
              </View>
            )
          })}
        </View>
        <PageFooter sessionTitle={session.title} />
      </Page>

    </Document>
  )
}
