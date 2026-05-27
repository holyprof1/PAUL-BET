/**
 * meeting-analysis.ts
 * Analyse algorithmique d'une transcription de réunion en français.
 * Gère les deux modes : texte écrit (avec ponctuation) ET transcription vocale (sans ponctuation).
 * Sans API externe — entièrement côté client.
 */
import { parseSmartNote, SmartTask } from '@/lib/utils'

export interface MeetingAnalysis {
  keyPoints:     string[]    // pour le PDF
  decisions:     string[]    // pour le PDF
  actions:       string[]    // pour le PDF
  nextSteps:     string[]    // pour le PDF
  detectedTasks: SmartTask[] // tâches avec dates (parseSmartNote)
  summary:       string      // résumé prose pour le PDF
  bullets:       string[]    // bullets compressés pour l'affichage vocal
}

// ── Patterns de détection ─────────────────────────────────────────────────────

// NOTE : pas de \b de fermeture sur les patterns contenant des chars accentués en fin
// (ex: décidé, acté) car \b JS ne gère pas les chars Unicode non-\w → utiliser (?=\s|$|[^a-z])

const OBLIGATION_RE   = /\b(?:il faut|on doit|vous devez|tu dois|je dois|nous devons|devra|devront|faudra|faudrait|doit être|doivent être|à réaliser|à faire|à valider|à envoyer|à préparer|à finaliser|à livrer|à remettre|à contacter)(?=\s|$|[^a-z])/i

const ACTION_VERBS_RE = /\b(?:préparer|envoyer|créer|contacter|appeler|réaliser|finaliser|valider|livrer|remettre|présenter|planifier|organiser|vérifier|analyser|développer|implémenter|tester|déployer|mettre en place|s'assurer|garantir|lancer|suivre|relancer|recruter|intégrer|former|documenter|rédiger|concevoir|estimer|chiffrer|signer|négocier|negocier|programmer|poster|publier|mettre à jour|revoir|réviser|briefer|rappeler|fixer|bloquer|réserver|confirmer|prendre en charge|s'occuper|gérer|traiter)(?=\s|$|[^a-z])/i

const DECISION_RE     = /\b(?:on décide|on a décidé|décision|nous avons décidé|c'est décidé|c'est acté|convenu que|il a été décidé|validé|approuvé|accord(?:é)? sur|retenu|choisi|opté pour|tranché|on part sur|on va avec|on prend|on a retenu|on a choisi|on a opté|on a acté)(?=\s|$|[^a-z])/i

const NEXT_STEP_RE    = /\b(?:prochain|prochaine|prochainement|suite à|lors de la prochaine|semaine prochaine|prochain sprint|prochain jalon|prochain rdv|prochaine réunion|à suivre|follow-up|relance|dans les prochains jours|la semaine d'après)\b/i

// Formes conjuguées courantes → infinitif
// Permet de normaliser "qu'on rappelle" → "rappeler", "il envoie" → "envoyer", etc.
const VERB_CONJ_MAP: Record<string, string> = {
  // -eler / -eter
  rappelle: 'rappeler', rappelles: 'rappeler', rappellent: 'rappeler',
  appelle: 'appeler', appelles: 'appeler', appellent: 'appeler',
  // -oyer
  envoie: 'envoyer', envoies: 'envoyer', envoient: 'envoyer',
  // -ancer
  relance: 'relancer', relances: 'relancer', relancent: 'relancer',
  lance: 'lancer', lances: 'lancer', lancent: 'lancer',
  // -acter / -outer / -orter
  contacte: 'contacter', contactes: 'contacter', contactent: 'contacter',
  // -arer
  prépare: 'préparer', prépares: 'préparer', préparent: 'préparer',
  // -ammer
  programme: 'programmer', programmes: 'programmer', programment: 'programmer',
  // -ster / -lier
  poste: 'poster', postes: 'poster', postent: 'poster',
  publie: 'publier', publies: 'publier', publient: 'publier',
  // -ider / -iser
  valide: 'valider', valides: 'valider', valident: 'valider',
  révise: 'réviser', révises: 'réviser', révisent: 'réviser',
  réalise: 'réaliser', réalises: 'réaliser', réalisent: 'réaliser',
  finalise: 'finaliser', finalises: 'finaliser', finalisent: 'finaliser',
  // -éer
  crée: 'créer', crées: 'créer', créent: 'créer',
  // -ifier
  vérifie: 'vérifier', vérifies: 'vérifier', vérifient: 'vérifier',
  // -enter / -irmer
  présente: 'présenter', présentes: 'présenter', présentent: 'présenter',
  confirme: 'confirmer', confirmes: 'confirmer', confirment: 'confirmer',
  // -ixer / -oquer / -érer
  fixe: 'fixer', fixes: 'fixer', fixent: 'fixer',
  bloque: 'bloquer', bloques: 'bloquer', bloquent: 'bloquer',
  gère: 'gérer', gères: 'gérer', gèrent: 'gérer',
  // irréguliers
  fait: 'faire', fais: 'faire', font: 'faire',
  prend: 'prendre', prends: 'prendre', prennent: 'prendre',
  voit: 'voir', vois: 'voir', voient: 'voir',
  revoit: 'revoir', revois: 'revoir', revoient: 'revoir',
  met: 'mettre', mets: 'mettre', mettent: 'mettre',
  remet: 'remettre', remets: 'remettre', remettent: 'remettre',
  // développe, recrute, etc.
  développe: 'développer', développes: 'développer', développent: 'développer',
  recrute: 'recruter', recrutes: 'recruter', recrutent: 'recruter',
  rédige: 'rédiger', rédiges: 'rédiger', rédigent: 'rédiger',
  négocie: 'négocier', négocies: 'négocier', négocient: 'négocier',
  estime: 'estimer', estimes: 'estimer', estiment: 'estimer',
  briefer: 'briefer', // already infinitive, kept for safety
  traite: 'traiter', traites: 'traiter', traitent: 'traiter',
  organise: 'organiser', organises: 'organiser', organisent: 'organiser',
  signe: 'signer', signes: 'signer', signent: 'signer',
  réserve: 'réserver', réserves: 'réserver', réservent: 'réserver',
}

// Set des formes conjuguées pour lookup rapide dans la fenêtre glissante
const CONJ_VERBS_SET = new Set(Object.keys(VERB_CONJ_MAP))

const FILLER_RE       = /^(?:euh|hm|hmm|ah|oui|non|ok|voilà|alors|donc|bon|bien|d'accord|parfait|exactement|effectivement|absolument|tout à fait|je pense|je crois|je dirais|c'est vrai|c'est ça|c'est bien|ça marche|on va dire|du coup)\s*[.,]?\s*$/i

// Mots connecteurs qui marquent un changement de sujet dans la parole
// On inclut aussi "il faut / on doit / il faudra" pour découper à chaque action
const SPEECH_BREAK_RE = /\s+(?=(?:mais\s|alors\s|donc\s|ensuite\s|après(?:\s+ça)?\s|puis\s|par\s+ailleurs\s|d'autre\s+part\s|en\s+plus\s|aussi\s|de\s+plus\s|par\s+contre\s|en\s+revanche\s|sinon\s|d'abord\s|premièrement\s|deuxièmement\s|troisièmement\s|enfin\s|pour\s+finir\s|pour\s+commencer\s|il\s+faut\s|on\s+doit\s|il\s+faudra\s|il\s+faudrait\s|j'ai\s+oublié\s|j'allais\s+dire\s))/gi

// ── Détection du mode ─────────────────────────────────────────────────────────

/** Retourne true si le texte ressemble à une transcription vocale (sans ponctuation) */
function isSpeechTranscript(text: string): boolean {
  const hasPunctuation = /[.!?]{2,}|[.!?]\s+[A-ZÀ-Ü]/.test(text)
  const wordCount      = text.trim().split(/\s+/).length
  return !hasPunctuation && wordCount > 10
}

// ── Segmentation : texte écrit ────────────────────────────────────────────────

function splitWrittenText(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|(?<=\n)/)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => s.length > 10 && !FILLER_RE.test(s))
}

// ── Segmentation : parole (sans ponctuation) ──────────────────────────────────

function segmentSpeech(text: string): string[] {
  // 1. Couper aux connecteurs de changement de sujet
  const marked = text.replace(SPEECH_BREAK_RE, ' |BREAK| ')

  const connectorSegments = marked
    .split('|BREAK|')
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => s.length > 8)

  // 2. Sub-couper chaque segment sur les verbes d'action (parole liste sans connecteurs)
  //    ex: "contacter thomas envoyer brief à marie programmer les posts"
  //    → ["contacter thomas", "envoyer brief à marie", "programmer les posts"]
  //    On ne coupe qu'après au moins 2 mots depuis la dernière coupe.
  const subsplit: string[] = []
  for (const seg of connectorSegments) {
    const words = seg.split(/\s+/)
    if (words.length <= 4) { subsplit.push(seg); continue }

    const cuts: number[] = [0]
    for (let i = 1; i < words.length; i++) {
      const lastCut = cuts[cuts.length - 1]
      // Minimum 2 mots depuis la dernière coupe avant de couper de nouveau
      if (i - lastCut < 2) continue
      if (ACTION_VERBS_RE.test(words[i]) || CONJ_VERBS_SET.has(words[i])) {
        cuts.push(i)
      }
    }

    if (cuts.length === 1) {
      subsplit.push(seg)
    } else {
      cuts.push(words.length)
      for (let j = 0; j < cuts.length - 1; j++) {
        const chunk = words.slice(cuts[j], cuts[j + 1]).join(' ')
        if (chunk.trim().length >= 5 && chunk.split(/\s+/).length >= 2) {
          subsplit.push(chunk.trim())
        }
      }
    }
  }

  // 3. Couper les segments encore trop longs (> 22 mots) aux verbes d'action
  const result: string[] = []
  for (const seg of subsplit) {
    const words = seg.split(/\s+/)
    if (words.length <= 22) {
      result.push(seg)
      continue
    }
    // Chercher un verbe d'action à l'intérieur pour couper
    let cutIdx = -1
    for (let i = 8; i < words.length - 4; i++) {
      const slice = words.slice(Math.max(0, i - 1), i + 3).join(' ')
      if (ACTION_VERBS_RE.test(slice) || OBLIGATION_RE.test(slice)) {
        cutIdx = i
        break
      }
    }
    if (cutIdx > 0) {
      result.push(words.slice(0, cutIdx).join(' '))
      result.push(words.slice(cutIdx).join(' '))
    } else {
      // Couper brutalement tous les 20 mots
      for (let i = 0; i < words.length; i += 20) {
        const chunk = words.slice(i, i + 20).join(' ')
        if (chunk.split(/\s+/).length >= 3) result.push(chunk)
      }
    }
  }

  return result.filter(s => s.length > 8 && !FILLER_RE.test(s))
}

// ── Normalisation ─────────────────────────────────────────────────────────────

function cleanSeg(s: string): string {
  return s.replace(/\s+/g, ' ').trim().replace(/\s+([,;:.])/g, '$1')
}

function finalize(s: string): string {
  if (!s) return s
  const t = s.charAt(0).toUpperCase() + s.slice(1)
  return /[.!?]$/.test(t) ? t : t + '.'
}

// ── Score d'importance ────────────────────────────────────────────────────────

function scoreImportance(sentence: string): number {
  const lower = sentence.toLowerCase()
  let score   = 0
  if (OBLIGATION_RE.test(lower))   score += 4
  if (ACTION_VERBS_RE.test(lower)) score += 3
  if (DECISION_RE.test(lower))     score += 5
  if (NEXT_STEP_RE.test(lower))    score += 2
  if (sentence.length > 15 && sentence.length < 120) score += 1
  if (/(?<=\s)[A-ZÀÂÉÊÈÎÔÙÛÜ][a-zàâéêèîôùûü]+/.test(sentence)) score += 1
  if (sentence.length > 200) score -= 1
  return score
}

// ── Déduplication douce ───────────────────────────────────────────────────────

function dedup(items: string[]): string[] {
  const result: string[] = []
  for (const s of items) {
    const words  = new Set(s.toLowerCase().split(/\s+/).filter(w => w.length > 4))
    const isDup  = result.some(r => {
      const rw   = new Set(r.toLowerCase().split(/\s+/).filter(w => w.length > 4))
      const inter = [...words].filter(w => rw.has(w))
      return inter.length / Math.max(1, Math.min(words.size, rw.size)) > 0.55
    })
    if (!isDup) result.push(s)
  }
  return result
}

// ── Compression en bullet court ───────────────────────────────────────────────
/**
 * Transforme un segment brut en bullet court et percutant.
 *
 * Exemples :
 *   "il faut relancer thomas aujourd'hui pour le devis"
 *   → "Relancer Thomas aujourd'hui pour le devis"   (38 cars)
 *
 *   "on doit programmer les posts et les stories pour la semaine prochaine sur instagram"
 *   → "Programmer les posts et les stories"   (36 cars)
 *
 *   "mettre le calendrier de production à jour avant jeudi parce que le client attend"
 *   → "Mettre le calendrier de production à jour"   (40 cars)
 */
function compressBullet(raw: string): string {
  let s = raw

  // ── 0a. Nettoyer les disfluences inline (euh, hm, bah…) ──────────────────
  s = s.replace(/\b(?:euh|hm+|bah|eh|hein|bon bon|ah bon)\b\s*/gi, ' ')
  s = s.replace(/\s{2,}/g, ' ').trim()

  // ── Helper : strip les connecteurs de transition ──────────────────────────
  const stripConn = (str: string) => str.replace(
    /^(?:alors\s+|aussi\s+|donc\s+|ensuite\s+|puis\s+|et\s+puis\s+|et\s+(?=\w)|mais\s+|sinon\s+|après\s+(?:ça\s+)?|du\s+coup\s+|au\s+fait\s+|bref\s+|par\s+ailleurs\s+|d'autre\s+part\s+|par\s+contre\s+|en\s+revanche\s+|en\s+plus\s+|de\s+plus\s+|voilà\s+(?:pour\s+)?|bon\s+(?:alors\s+)?)\s*/i,
    ''
  )

  // ── 0b. Strip connecteurs de tête ─────────────────────────────────────────
  s = stripConn(s)

  // ── 1. Strip marqueurs d'obligation en tête ───────────────────────────────
  s = s.replace(
    /^(?:il faut(?:\s+que)?|on doit(?:\s+absolument)?|vous devez|tu dois|je dois|nous devons|il faudra(?:\s+que)?|il faudrait(?:\s+que)?|faudra|devra|devront|n'oublie(?:z|r)?\s+pas\s+(?:de\s+)?|pense(?:z|r)\s+à\s+|assure(?:z|r)-(?:vous|toi)\s+(?:de\s+)?|ne pas oublier(?:\s+de)?\s+|penser à\s+|veiller à\s+|s'assurer(?:\s+de)?\s+|se charger(?:\s+de)?\s+|il\s+est\s+important\s+de\s+|on\s+a\s+besoin\s+de\s+|qu'on\s+)\s*/i,
    ''
  )

  // 1b. Re-passer connecteurs ("il faut aussi X" → reste "aussi X")
  //     + strip "qu'on" résiduel ("il faut qu'on rappelle" → "qu'on rappelle" → "rappelle")
  //     Utilise \s* (pas \s+) pour gérer aussi le cas où "qu'on" est en fin de chaîne
  s = stripConn(s)
  s = s.replace(/^qu[e''][''']?on\s*/i, '')

  // ── 1c. Strip sujet pronominal + normaliser le premier verbe conjugué ────
  //    "on programme les posts" → "programme les posts" → "programmer les posts"
  //    "qu'on rappelle thomas" → "rappelle thomas"      → "rappeler thomas"
  //    "il envoie le brief"    → "envoie le brief"      → "envoyer le brief"
  {
    // Strip "on/il/elle/ils/elles" quand suivi d'un verbe d'action conjugué
    const proMatch = s.match(/^(on|il|elle|ils|elles)\s+(\S+)/i)
    if (proMatch) {
      const nextW = proMatch[2].toLowerCase().replace(/['']/g, "'")
      if (CONJ_VERBS_SET.has(nextW)) s = s.slice(proMatch[1].length + 1)
    }
    // Normaliser le premier verbe conjugué → infinitif
    const spIdx = s.indexOf(' ')
    const fw    = (spIdx > 0 ? s.slice(0, spIdx) : s).toLowerCase().replace(/['']/g, "'")
    const inf   = VERB_CONJ_MAP[fw]
    if (inf) s = inf + (spIdx > 0 ? s.slice(spIdx) : '')
  }

  // ── 2. Strip marqueurs de décision en tête ────────────────────────────────
  s = s.replace(
    /^(?:c'est\s+décidé\s*,?\s*(?:que\s+)?|il\s+a\s+été\s+décidé\s+(?:de|que)\s+|on\s+a\s+décidé\s+(?:de|que)\s+|nous\s+avons\s+décidé\s+(?:de|que)\s+|c'est\s+acté\s*,?\s*(?:que\s+)?|décision\s*:\s*|on\s+part\s+sur\s+(?:le\s+fait\s+(?:de|que)\s+)?)/i,
    ''
  )

  // ── 2b. Si marqueur de décision au MILIEU de la phrase → extraire ce qui suit
  //    "on a fait le point et on a décidé de reporter…" → "Reporter…"
  const midDecision = s.match(
    /\bon\s+a\s+décidé\s+(?:de|que)\s+(.{5,})/i
  ) || s.match(
    /\bc'est\s+(?:décidé|acté)\s*[,:]?\s*(?:on\s+(?:va|part\s+sur)\s+)?(.{5,})/i
  ) || s.match(
    /\bon\s+(?:a\s+)?(?:retenu|choisi|opté\s+pour|part\s+sur)\s+(.{4,})/i
  )
  if (midDecision) s = midDecision[1]

  // ── 3. Couper subordonnées causales en queue ──────────────────────────────
  s = s.replace(
    /\s+(?:parce\s+qu[e']|car\s|étant\s+donné\s+(?:qu[e']\s+)?|sachant\s+qu[e']|dans\s+le\s+but\s+de|en\s+vue\s+de|de\s+façon\s+à|de\s+manière\s+à|vu\s+qu[e']|du\s+fait\s+qu[e']).+$/i,
    ''
  )

  // ── 4. Couper "pour + infinitif vrai" en queue ────────────────────────────
  s = s.replace(
    /^(.{15,}?)\s+pour\s+(?!(?:le|la|les|l[''']|un|une|des|du|de)\s)(?:(?:lui|leur|se|s[''']|me|te|nous|vous|en|y)\s+)?[a-zàâéêèîôùûü]{2,}(?:er|ir|re)\b.{0,50}$/i,
    '$1'
  )

  // ── 5. Couper "et + verbe d'action" traînant en queue ────────────────────
  //    "préparer la présentation et envoyer le brief" → "préparer la présentation"
  s = s.replace(
    /\s+et\s+(?:aussi\s+)?(?:préparer|envoyer|créer|contacter|appeler|relancer|programmer|poster|publier|mettre|revoir|réviser|fixer|rappeler|briefer|valider|signer|rédiger|vérifier|analyser|lancer|suivre|finaliser|confirmer|gérer|traiter|organiser|bloquer|réserver|estimer)\b.+$/i,
    ''
  )

  // ── 6. Supprimer les fillers de fin ───────────────────────────────────────
  s = s.replace(
    /\s*(?:le plus tôt possible|dès que possible|au plus vite|si possible|dans les meilleurs délais|rapidement|de toute urgence|sans tarder)\.?$/i,
    ''
  )

  // ── 7. Nettoyer les mots de liaison orphelins en fin ─────────────────────
  //    Note: les segments passent par finalize() qui ajoute un "." → on consomme aussi la ponctuation
  s = s.replace(/\s+(?:et|ou|mais|avec|de|du|à|par|sur|en|pour|dans|que|qui)[.,;:!?]*\s*$/i, '')

  s = s.trim()

  // ── 8. Capitaliser ────────────────────────────────────────────────────────
  if (s.length > 0) s = s.charAt(0).toUpperCase() + s.slice(1)

  // ── 9. Supprimer ponctuation finale ──────────────────────────────────────
  s = s.replace(/[.!?,;:]+$/, '').trim()

  // ── 10. Tronquer à 58 cars à la frontière d'un mot ───────────────────────
  if (s.length > 58) {
    const cut       = s.slice(0, 55)
    const lastSpace = cut.lastIndexOf(' ')
    s = (lastSpace > 20 ? cut.slice(0, lastSpace) : cut) + '…'
  }

  return s
}

// ── Construction des bullets ──────────────────────────────────────────────────

function buildBullets(
  decisions: string[],
  actions:   string[],
  nextSteps: string[],
  keyPoints: string[],
): string[] {
  // Priorité : décisions > actions > étapes suivantes > points clés
  const pool = [
    ...decisions.slice(0, 3),
    ...actions.slice(0, 7),
    ...nextSteps.slice(0, 3),
    ...(decisions.length + actions.length < 4 ? keyPoints.slice(0, 4) : []),
  ]

  const compressed = pool
    .map(compressBullet)
    .filter(b => b.length > 4)

  return dedup(compressed).slice(0, 12)
}

// ── Résumé prose (pour le PDF) ────────────────────────────────────────────────

function buildSummary(topSegments: string[]): string {
  if (topSegments.length === 0) return 'Aucun contenu détectable dans la transcription.'
  return topSegments.slice(0, 3).map(finalize).join(' ')
}

// ── Conversion bullets → SmartTask[] ─────────────────────────────────────────
/**
 * Chaque bullet de la synthèse devient une tâche à valider.
 * On tente de récupérer une date/heure depuis la transcription originale
 * en cherchant un contexte proche des mots-clés du bullet.
 * Si aucune date n'est trouvée, la tâche est créée sans date.
 */
function bulletsToTasks(bullets: string[], transcript: string): SmartTask[] {
  const transcriptWords = transcript.toLowerCase().split(/\s+/)
  const tasks: SmartTask[] = []

  // Patterns de date/heure inline dans les bullets compressés
  const DATE_RE  = /\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b|\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|aujourd'hui|ce soir|lundi prochain|mardi prochain)\b|\b(\d{1,2})\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b/i
  const TIME_RE  = /\b([01]?\d|2[0-3])h([0-5]\d)?\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i

  // Mapping jour → date ISO relative
  const TODAY = new Date()
  function relativeDate(word: string): string | null {
    const w = word.toLowerCase()
    const d = new Date(TODAY)
    if (w === "aujourd'hui" || w === 'ce soir') return d.toISOString().slice(0, 10)
    if (w === 'demain') { d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) }
    const days: Record<string, number> = { lundi:1, mardi:2, mercredi:3, jeudi:4, vendredi:5, samedi:6, dimanche:0 }
    const target = days[w.replace(' prochain','').trim()]
    if (target === undefined) return null
    let diff = (target - d.getDay() + 7) % 7
    if (diff === 0) diff = 7
    d.setDate(d.getDate() + diff)
    return d.toISOString().slice(0, 10)
  }

  for (const bullet of bullets) {
    // ── 1. Inférer le type depuis le contenu du bullet ──────────────────────
    let type: SmartTask['type'] = 'task'
    if (/\b(?:réunion|meeting|call|rendez-vous|rdv|visio)\b/i.test(bullet))   type = 'meeting'
    else if (/\b(?:rappel|reminder|penser à|ne pas oublier)\b/i.test(bullet)) type = 'reminder'
    else if (/\b(?:deadline|délai|date limite|avant le|avant vendredi|avant lundi|rendre|livrer)\b/i.test(bullet)) type = 'deadline'

    // ── 2. Inférer la priorité ──────────────────────────────────────────────
    let priority: SmartTask['priority'] = 'medium'
    if (/\b(?:urgent|critique|immédiat|immédiatement|maintenant|aujourd'hui|ce soir)\b/i.test(bullet)) priority = 'urgent'
    else if (/\b(?:important|priorité|haute priorité|vite|rapidement|demain)\b/i.test(bullet)) priority = 'high'
    else if (/\b(?:éventuellement|si possible|quand possible|basse priorité)\b/i.test(bullet)) priority = 'low'

    // ── 3. Chercher date/heure directement dans le bullet ──────────────────
    let due_date: string | null = null
    let due_time: string | null = null

    const dateMatch = DATE_RE.exec(bullet)
    if (dateMatch) {
      // Date numérique jj/mm
      if (dateMatch[1] && dateMatch[2]) {
        const day   = dateMatch[1].padStart(2, '0')
        const month = dateMatch[2].padStart(2, '0')
        const year  = dateMatch[3] ? (dateMatch[3].length === 2 ? '20' + dateMatch[3] : dateMatch[3]) : TODAY.getFullYear().toString()
        due_date = `${year}-${month}-${day}`
      }
      // Jour relatif ou nommé
      else if (dateMatch[4]) {
        due_date = relativeDate(dateMatch[4])
      }
      // Jour + mois écrit
      else if (dateMatch[5]) {
        const MONTHS: Record<string,string> = { janvier:'01', février:'02', mars:'03', avril:'04', mai:'05', juin:'06', juillet:'07', août:'08', septembre:'09', octobre:'10', novembre:'11', décembre:'12' }
        const parts = bullet.match(/(\d{1,2})\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/i)
        if (parts) {
          const month = MONTHS[parts[2].toLowerCase()] || '01'
          due_date = `${TODAY.getFullYear()}-${month}-${parts[1].padStart(2,'0')}`
        }
      }
    }

    const timeMatch = TIME_RE.exec(bullet)
    if (timeMatch) {
      const h = (timeMatch[1] || timeMatch[3] || '0').padStart(2, '0')
      const m = (timeMatch[2] || timeMatch[4] || '00').padStart(2, '0')
      due_time = `${h}:${m}`
    }

    // ── 4. Si pas de date dans le bullet, chercher dans le contexte transcript ──
    if (!due_date) {
      // Trouver les mots-clés significatifs du bullet (≥5 chars)
      const keywords = bullet.toLowerCase().split(/\s+/).filter(w => w.length >= 5).slice(0, 3)
      if (keywords.length > 0) {
        for (let i = 0; i < transcriptWords.length; i++) {
          if (!keywords.some(kw => transcriptWords[i].includes(kw))) continue
          // Fenêtre de 10 mots après le mot-clé, stoppée aux marqueurs de rupture
          const STOP_WINDOW_RE = /^(?:il|on|mais|ensuite|sinon|donc|par|et|aussi)$/
          const raw = transcriptWords.slice(i, Math.min(transcriptWords.length, i + 12))
          let stopAt = raw.length
          for (let wi = 1; wi < raw.length; wi++) {
            if (STOP_WINDOW_RE.test(raw[wi]) && raw[wi+1] && /^(?:faut|doit|faudra|faudrait|part|prend)$/.test(raw[wi+1] || '')) {
              stopAt = wi; break
            }
          }
          const windowText = raw.slice(0, stopAt).join(' ')
          const wDateMatch = DATE_RE.exec(windowText)
          if (wDateMatch) {
            if (wDateMatch[1] && wDateMatch[2]) {
              const day   = wDateMatch[1].padStart(2, '0')
              const month = wDateMatch[2].padStart(2, '0')
              const year  = wDateMatch[3] ? (wDateMatch[3].length === 2 ? '20' + wDateMatch[3] : wDateMatch[3]) : TODAY.getFullYear().toString()
              due_date = `${year}-${month}-${day}`
            } else if (wDateMatch[4]) {
              due_date = relativeDate(wDateMatch[4])
            }
          }
          const wTimeMatch = TIME_RE.exec(windowText)
          if (wTimeMatch && !due_time) {
            const h = (wTimeMatch[1] || wTimeMatch[3] || '0').padStart(2, '0')
            const m = (wTimeMatch[2] || wTimeMatch[4] || '00').padStart(2, '0')
            due_time = `${h}:${m}`
          }
          break
        }
      }
    }

    tasks.push({ title: bullet, due_date, due_time, type, priority, raw: bullet })
  }

  return tasks
}

// ── Fonction principale ───────────────────────────────────────────────────────

export function analyzeMeetingTranscript(transcript: string): MeetingAnalysis {
  const empty: MeetingAnalysis = {
    keyPoints: [], decisions: [], actions: [], nextSteps: [],
    detectedTasks: [], summary: '', bullets: [],
  }
  if (!transcript.trim()) return empty

  // Segmentation adaptée au type d'entrée
  const isSpeech = isSpeechTranscript(transcript)
  const rawSegs  = isSpeech
    ? segmentSpeech(transcript)
    : splitWrittenText(transcript)

  const segments = rawSegs.map(cleanSeg)

  // Catégorisation
  const decisions: string[] = []
  const actions:   string[] = []
  const nextSteps: string[] = []
  const general:   { score: number; text: string }[] = []

  for (const s of segments) {
    const lower = s.toLowerCase()
    if (DECISION_RE.test(lower)) {
      decisions.push(finalize(s))
    } else if (OBLIGATION_RE.test(lower) || ACTION_VERBS_RE.test(lower)) {
      actions.push(finalize(s))
    } else if (NEXT_STEP_RE.test(lower)) {
      nextSteps.push(finalize(s))
    } else {
      general.push({ score: scoreImportance(s), text: s })
    }
  }

  // Pour les transcriptions vocales : scanner le texte brut mot par mot
  // pour récupérer les actions que la segmentation aurait découpées en milieu de phrase
  if (isSpeech) {
    const words  = transcript.toLowerCase().split(/\s+/)
    // Clé de dédup basée sur les 3 premiers mots significatifs du contexte
    const seenKeys = new Set(
      actions.concat(decisions).map(a => a.toLowerCase().split(/\s+/).slice(0, 4).join(' '))
    )

    for (let i = 0; i < words.length; i++) {
      // Détecter "il faut" (2 mots) ou obligation/action sur 1 mot
      const w1 = words[i]
      const w2 = i + 1 < words.length ? words[i + 1] : ''
      const twoWords = `${w1} ${w2}`

      let startIdx = -1
      if (OBLIGATION_RE.test(twoWords)) {
        startIdx = i       // commence au "il faut / on doit"
        i++                // sauter le 2e mot du bigramme
      } else if (ACTION_VERBS_RE.test(w1) || CONJ_VERBS_SET.has(w1)) {
        startIdx = i       // commence directement au verbe (infinitif ou conjugué)
      }
      if (startIdx < 0) continue

      // Fenêtre : du trigger jusqu'à +10 mots max
      const windowWords = words.slice(startIdx, Math.min(words.length, startIdx + 10))

      // Stopper à :
      //   • un connecteur de rupture (mais, sinon, ensuite…)
      //   • un autre verbe d'action après les 2 premiers mots (capture "verb1 … et verb2" → deux bullets)
      const STOP_CONN_RE = /^(?:mais|sinon|alors|ensuite|puis|donc|enfin|par|et|ou|aussi)$/i
      let stopAt = windowWords.length
      for (let wi = 1; wi < windowWords.length; wi++) {
        if (STOP_CONN_RE.test(windowWords[wi])) { stopAt = wi; break }
        // Après 2 mots : nouveau verbe d'action (infinitif ou conjugué) = nouvelle action
        if (wi >= 2 && (ACTION_VERBS_RE.test(windowWords[wi]) || CONJ_VERBS_SET.has(windowWords[wi]))) {
          stopAt = wi; break
        }
      }
      const ctx    = windowWords.slice(0, stopAt).join(' ')
      if (ctx.split(/\s+/).length < 2) continue   // trop court = bruit

      const ctxKey = ctx.split(/\s+/).slice(0, 4).join(' ')
      if (!seenKeys.has(ctxKey)) {
        seenKeys.add(ctxKey)
        if (DECISION_RE.test(ctx)) {
          decisions.push(finalize(ctx))
        } else {
          actions.push(finalize(ctx))
        }
        // Skip uniquement les mots consommés → permet de capter le verbe suivant
        i = startIdx + stopAt - 1
      }
    }
  }

  const keyPoints    = dedup(
    general.sort((a, b) => b.score - a.score).slice(0, 6).map(x => finalize(x.text))
  )
  const dedupDec    = dedup(decisions).slice(0, 5)
  const dedupAct    = dedup(actions).slice(0, 8)
  const dedupNext   = dedup(nextSteps).slice(0, 4)

  // Résumé prose
  const allScored = segments
    .map(s => ({ score: scoreImportance(s), text: s }))
    .sort((a, b) => b.score - a.score)
  const summary = buildSummary(allScored.map(x => x.text))

  // Bullets compressés (source unique de vérité pour l'affichage ET les tâches)
  const bullets = buildBullets(dedupDec, dedupAct, dedupNext, keyPoints)

  // Tâches = les bullets de la synthèse (avec enrichissement date/heure depuis le transcript)
  const detectedTasks = bulletsToTasks(bullets, transcript)

  return {
    keyPoints:  keyPoints.slice(0, 6),
    decisions:  dedupDec,
    actions:    dedupAct,
    nextSteps:  dedupNext,
    detectedTasks,
    summary,
    bullets,
  }
}
