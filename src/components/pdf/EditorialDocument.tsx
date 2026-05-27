/* eslint-disable @next/next/no-img-element */
import React from 'react'
import {
  Document, Page, Text, View, Image, StyleSheet,
} from '@react-pdf/renderer'
import type { EditorialPost, Client } from '@/types'

// ── Lookups ──────────────────────────────────────────────────────────────────
const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']
const FORMAT_NAMES: Record<string, string> = { reel:'Reel', visuel:'Visuel', carrousel:'Carrousel', photo:'Photo', story:'Story' }
const FORMAT_CLR:  Record<string, string> = { reel:'#10b981', visuel:'#3b82f6', carrousel:'#ec4899', photo:'#f59e0b', story:'#8b5cf6' }
const NET_NAMES:   Record<string, string> = { instagram:'Instagram', facebook:'Facebook', tiktok:'TikTok', x:'X', linkedin:'LinkedIn' }
const NET_CLR:     Record<string, string> = { instagram:'#e1306c', facebook:'#1877f2', tiktok:'#010101', x:'#1a1a1a', linkedin:'#0a66c2' }

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  // ── Page
  page: { backgroundColor: '#ffffff', fontFamily: 'Helvetica', flexDirection: 'column' },

  // ── Cover
  coverPage: { flexDirection: 'column', flex: 1 },
  coverBody: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 50 },
  coverLabel: { fontSize: 10, letterSpacing: 3, color: 'rgba(255,255,255,0.65)', marginBottom: 16 },
  coverClient: { fontSize: 34, fontFamily: 'Helvetica-Bold', color: '#fff', marginBottom: 10, textAlign: 'center' },
  coverMonth: { fontSize: 16, color: 'rgba(255,255,255,0.8)', marginBottom: 32 },
  badgeRow: { flexDirection: 'row', gap: 10 },
  badge: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20 },
  badgeText: { color: '#fff', fontSize: 11 },
  coverFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 40, paddingVertical: 14,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)',
  },
  coverFooterText: { color: 'rgba(255,255,255,0.5)', fontSize: 8 },

  // ── Post header
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 22, paddingVertical: 9,
  },
  headerLeft:  { color: '#fff', fontSize: 9,  fontFamily: 'Helvetica-Bold', letterSpacing: 0.6 },
  headerRight: { color: 'rgba(255,255,255,0.75)', fontSize: 9 },

  // ── Body columns
  body: { flex: 1, flexDirection: 'row' },
  leftCol: { width: '36%', padding: 18, borderRightWidth: 1, borderRightColor: '#efefef', flexDirection: 'column' },
  rightCol: { flex: 1, padding: 18, flexDirection: 'column' },

  // ── Image box
  imgBox: { width: '100%', height: 180, backgroundColor: '#f5f5f5', borderRadius: 8, marginBottom: 14, overflow: 'hidden' },
  imgEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imgEmptyText: { fontSize: 8, color: '#bbb' },
  imgFull: { width: '100%', height: '100%', objectFit: 'cover' } as any,

  // ── Format / Networks
  fmtBadge: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 10 },
  fmtText:  { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  netWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  netBadge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  netText:  { fontSize: 8, fontFamily: 'Helvetica-Bold' },

  // ── Right col content
  postTitle: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: '#111827', marginBottom: 8, lineHeight: 1.3 },
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  pill: { backgroundColor: '#f3f4f6', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 8.5, color: '#374151' },
  sep: { borderBottomWidth: 1, borderBottomColor: '#f0f0f0', marginVertical: 8 },
  sectionLabel: { fontSize: 7, letterSpacing: 1.8, color: '#9ca3af', marginBottom: 5 },
  sectionText: { fontSize: 9.5, color: '#374151', lineHeight: 1.55 },
  hashText: { fontSize: 9, color: '#3b82f6', lineHeight: 1.4 },

  // ── Footer
  footer: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 22, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: '#f0f0f0',
  },
  footerText: { fontSize: 7.5, color: '#9ca3af' },
})

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(s: string) {
  return new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' })
}
function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number)
  return `${MONTHS_FR[mo - 1]} ${y}`
}
function today() {
  return new Date().toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' })
}

// ── Post slide ────────────────────────────────────────────────────────────────
function PostSlide({
  post, client, pageNum, total,
}: { post: EditorialPost; client: Client; pageNum: number; total: number }) {
  const isStory = (post.type || 'post') === 'story'
  const cc = client.color || '#3b82f6'
  const fc = FORMAT_CLR[post.format] || '#6b7280'

  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      {/* Header */}
      <View style={[S.header, { backgroundColor: cc }]}>
        <Text style={S.headerLeft}>
          {client.name.toUpperCase()}  ·  {isStory ? 'STORY' : 'POST'} #{post.post_number}  ·  SEMAINE {post.week}
        </Text>
        <Text style={S.headerRight}>{fmtDate(post.post_date)}  ·  {post.post_time}</Text>
      </View>

      {/* Body */}
      <View style={S.body}>
        {/* Left */}
        <View style={S.leftCol}>
          <View style={S.imgBox}>
            {post.reference_image_url ? (
              <Image src={post.reference_image_url} style={S.imgFull} />
            ) : (
              <View style={S.imgEmpty}>
                <Text style={S.imgEmptyText}>Aucune image de reference</Text>
              </View>
            )}
          </View>
          {!isStory && (
            <View style={[S.fmtBadge, { backgroundColor: fc + '22' }]}>
              <Text style={[S.fmtText, { color: fc }]}>{FORMAT_NAMES[post.format] || post.format}</Text>
            </View>
          )}
          {post.social_networks && post.social_networks.length > 0 && (
            <View style={S.netWrap}>
              {post.social_networks.map(sn => (
                <View key={sn} style={[S.netBadge, { backgroundColor: NET_CLR[sn] + '18' }]}>
                  <Text style={[S.netText, { color: NET_CLR[sn] }]}>{NET_NAMES[sn] || sn}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Right */}
        <View style={S.rightCol}>
          <Text style={S.postTitle}>{post.title}</Text>
          <View style={S.pillRow}>
            <View style={S.pill}><Text style={S.pillText}>{fmtDate(post.post_date)}</Text></View>
            <View style={S.pill}><Text style={S.pillText}>{post.post_time}</Text></View>
          </View>

          {post.da_description ? (
            <>
              <View style={S.sep} />
              <Text style={S.sectionLabel}>DIRECTION ARTISTIQUE</Text>
              <Text style={S.sectionText}>{post.da_description}</Text>
            </>
          ) : null}

          {!isStory && post.caption ? (
            <>
              <View style={S.sep} />
              <Text style={S.sectionLabel}>CAPTION</Text>
              <Text style={S.sectionText}>{post.caption}</Text>
            </>
          ) : null}

          {!isStory && post.call_to_action ? (
            <>
              <View style={S.sep} />
              <Text style={S.sectionLabel}>CALL TO ACTION</Text>
              <Text style={S.sectionText}>{post.call_to_action}</Text>
            </>
          ) : null}

          {!isStory && post.hashtags ? (
            <>
              <View style={S.sep} />
              <Text style={S.sectionLabel}>HASHTAGS</Text>
              <Text style={S.hashText}>{post.hashtags}</Text>
            </>
          ) : null}
        </View>
      </View>

      {/* Footer */}
      <View style={[S.footer, { borderTopColor: cc + '30' }]}>
        <Text style={S.footerText}>WTF Agency  ·  Document confidentiel  ·  Pour validation client</Text>
        <Text style={S.footerText}>{pageNum} / {total}</Text>
      </View>
    </Page>
  )
}

// ── Main document ─────────────────────────────────────────────────────────────
export interface EditorialDocumentProps {
  posts:  EditorialPost[]
  client: Client
  month:  string   // "2026-05"
}

export function EditorialDocument({ posts, client, month }: EditorialDocumentProps) {
  const ml  = monthLabel(month)
  const cc  = client.color || '#3b82f6'
  const postsOnly   = posts.filter(p => (p.type || 'post') === 'post')
  const storiesOnly = posts.filter(p => p.type === 'story')
  // Cover = page 1, then sorted: posts first, stories after
  const orderedPosts = [...postsOnly, ...storiesOnly]
  const total = 1 + orderedPosts.length

  return (
    <Document
      title={`Calendrier Editorial - ${client.name} - ${ml}`}
      author="WTF Agency"
      subject="Pour validation client"
    >
      {/* ── Cover ── */}
      <Page size="A4" orientation="landscape" style={[S.page, { backgroundColor: cc }]}>
        <View style={S.coverBody}>
          <Text style={S.coverLabel}>CALENDRIER EDITORIAL</Text>
          <Text style={S.coverClient}>{client.name}</Text>
          <Text style={S.coverMonth}>{ml}</Text>
          <View style={S.badgeRow}>
            {postsOnly.length > 0 && (
              <View style={S.badge}>
                <Text style={S.badgeText}>{postsOnly.length} Post{postsOnly.length > 1 ? 's' : ''}</Text>
              </View>
            )}
            {storiesOnly.length > 0 && (
              <View style={S.badge}>
                <Text style={S.badgeText}>{storiesOnly.length} Stor{storiesOnly.length > 1 ? 'ies' : 'y'}</Text>
              </View>
            )}
          </View>
        </View>
        <View style={S.coverFooter}>
          <Text style={S.coverFooterText}>WTF Agency  ·  Document confidentiel  ·  Pour validation client</Text>
          <Text style={S.coverFooterText}>Prepare le {today()}</Text>
        </View>
      </Page>

      {/* ── One slide per post / story ── */}
      {orderedPosts.map((post, i) => (
        <PostSlide
          key={post.id}
          post={post}
          client={client}
          pageNum={i + 2}
          total={total}
        />
      ))}
    </Document>
  )
}
