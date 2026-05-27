import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, isPast, isToday, isTomorrow } from 'date-fns'
import { fr } from 'date-fns/locale'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: string | Date, fmt = 'dd MMM yyyy') {
  return format(new Date(date), fmt, { locale: fr })
}

export function formatDateTime(date: string | Date) {
  return format(new Date(date), 'dd MMM yyyy à HH:mm', { locale: fr })
}

export function isOverdue(date: string | Date): boolean {
  return isPast(new Date(date)) && !isToday(new Date(date))
}

export function getDueDateLabel(date: string | Date): string {
  const d = new Date(date)
  if (isToday(d)) return "Aujourd'hui"
  if (isTomorrow(d)) return 'Demain'
  if (isPast(d)) return `En retard - ${formatDate(d)}`
  return formatDate(d)
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

// Parse smart note: detect lines with dates like "Task - 25/06/2024" or "Task pour le 25 juin"
export function parseNoteForTasks(content: string): Array<{
  title: string
  due_date: string | null
  raw: string
}> {
  return parseSmartNote(content).map(t => ({ title: t.title, due_date: t.due_date, raw: t.raw }))
}

// ── Mots-clés & types détectés ───────────────────────────────────────────────
export type SmartTaskType = 'task' | 'meeting' | 'reminder' | 'deadline'

export interface SmartTask {
  title:    string
  due_date: string | null
  due_time: string | null
  type:     SmartTaskType
  priority: 'low' | 'medium' | 'high' | 'urgent'
  raw:      string
}

const MONTHS_FR: Record<string, number> = {
  janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5,
  juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10,
  décembre: 11, decembre: 11,
}
const DAYS_FR: Record<string, number> = {
  dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6,
}

/**
 * Algorithme de détection intelligente dans une note en français.
 * Repère les mots-clés (réunion, rappel, deadline, tâche…),
 * extrait la date (absolue, écrite ou relative) et l'heure,
 * puis retourne une liste de SmartTask prêts à être créés.
 */
export function parseSmartNote(content: string): SmartTask[] {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const lines = content.split('\n').filter(l => l.trim().length > 2)
  const results: SmartTask[] = []

  for (const line of lines) {
    const lower = line.toLowerCase()

    // ── 1. Type & priorité ────────────────────────────────────────────────
    let type: SmartTaskType = 'task'
    let priority: SmartTask['priority'] = 'medium'

    if (/réunion|reunion|meeting|rendez-vous|rendez vous|rdv|appel\s|visio|conférence|conference|standup|stand-up/.test(lower)) {
      type = 'meeting'
    } else if (/\brappel\b|rappelle[- ]moi|penser\s+à|pense\s+à|n[''']oublie\s+pas|ne\s+pas\s+oublier/.test(lower)) {
      type = 'reminder'
    } else if (/deadline|à\s+rendre|dossier\s+à|livraison|livrer|remettre|soumettre|échéance|echeance/.test(lower)) {
      type = 'deadline'
      priority = 'high'
    }

    if (/\burgent\b|asap|critique|prioritaire/.test(lower)) priority = 'urgent'

    // ── 2. Indicateur de tâche obligatoire ────────────────────────────────
    // La ligne doit contenir un mot-clé OU un marqueur de liste OU une date
    const hasKeyword = /réunion|reunion|meeting|rdv|rappel|deadline|à\s+rendre|dossier|livr|tâche|tache|à\s+faire|todo|urgent|remettre|soumettre|penser|appel|visio|rendez-vous/.test(lower)
    const hasBullet  = /^[\s]*[-•*✓✗>]\s+/.test(line) || /^\[(?:todo|action|tâche|task)\]/i.test(line)

    // ── 3. Heure ──────────────────────────────────────────────────────────
    let due_time: string | null = null
    const timeMatch = line.match(/(?:à|vers|pour)\s+(\d{1,2})[h:](\d{2})?|\b(\d{1,2})h(\d{2})?\b/i)
    if (timeMatch) {
      const h = parseInt(timeMatch[1] ?? timeMatch[3])
      const m = parseInt(timeMatch[2] ?? timeMatch[4] ?? '0')
      if (!isNaN(h) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        due_time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
      }
    }

    // ── 4. Date ───────────────────────────────────────────────────────────
    let due_date: string | null = null

    // DD/MM/YYYY ou DD/MM ou DD-MM-YYYY
    const numDate = line.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/)
    if (numDate) {
      const day   = parseInt(numDate[1])
      const month = parseInt(numDate[2]) - 1
      const rawY  = numDate[3] ? parseInt(numDate[3]) : today.getFullYear()
      const year  = rawY < 100 ? 2000 + rawY : rawY
      if (day >= 1 && day <= 31 && month >= 0 && month <= 11) {
        const d = new Date(year, month, day)
        if (!isNaN(d.getTime())) due_date = d.toISOString().split('T')[0]
      }
    }

    // "25 juin 2025" ou "25 juin"
    if (!due_date) {
      const writtenDate = line.match(
        /(\d{1,2})\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)(?:\s+(\d{4}))?/i,
      )
      if (writtenDate) {
        const day   = parseInt(writtenDate[1])
        const month = MONTHS_FR[writtenDate[2].toLowerCase()]
        const year  = writtenDate[3] ? parseInt(writtenDate[3]) : today.getFullYear()
        if (month !== undefined) {
          const d = new Date(year, month, day)
          if (!isNaN(d.getTime())) due_date = d.toISOString().split('T')[0]
        }
      }
    }

    // Dates relatives
    if (!due_date) {
      if (/\baujourd[''']hui\b/.test(lower)) {
        due_date = today.toISOString().split('T')[0]
      } else if (/\bdemain\b/.test(lower)) {
        const d = new Date(today); d.setDate(d.getDate() + 1)
        due_date = d.toISOString().split('T')[0]
      } else if (/\bapr[eè]s[- ]demain\b/.test(lower)) {
        const d = new Date(today); d.setDate(d.getDate() + 2)
        due_date = d.toISOString().split('T')[0]
      } else {
        const inDays = lower.match(/dans\s+(\d+)\s+jours?/)
        if (inDays) {
          const d = new Date(today); d.setDate(d.getDate() + parseInt(inDays[1]))
          due_date = d.toISOString().split('T')[0]
        }
        const inWeeks = lower.match(/dans\s+(\d+)\s+semaines?/)
        if (inWeeks) {
          const d = new Date(today); d.setDate(d.getDate() + parseInt(inWeeks[1]) * 7)
          due_date = d.toISOString().split('T')[0]
        }
      }

      // Noms de jours ("lundi", "vendredi prochain"…)
      if (!due_date) {
        for (const [dayName, dayNum] of Object.entries(DAYS_FR)) {
          if (new RegExp(`\\b${dayName}(?:\\s+prochain)?\\b`).test(lower)) {
            const d    = new Date(today)
            const diff = (dayNum - d.getDay() + 7) % 7 || 7
            d.setDate(d.getDate() + diff)
            due_date = d.toISOString().split('T')[0]
            break
          }
        }
      }
    }

    // ── 5. Filtrage : on n'inclut que les lignes exploitables ─────────────
    if (!due_date && !hasKeyword && !hasBullet) continue

    // ── 6. Nettoyage du titre ─────────────────────────────────────────────
    let title = line
      // Marqueurs de liste
      .replace(/^[\s\-•*✓✗>]+/, '')
      .replace(/^\[(?:TODO|ACTION|TÂCHE|TASK)\]\s*/i, '')
      // Supprimer la date numérique
      .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/, '')
      // Supprimer la date écrite
      .replace(/\d{1,2}\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)(?:\s+\d{4})?/gi, '')
      // Supprimer l'heure
      .replace(/(?:à|vers|pour)\s+\d{1,2}[h:]\d{0,2}/gi, '')
      .replace(/\b\d{1,2}h\d{0,2}\b/gi, '')
      // Supprimer les dates relatives
      .replace(/\b(?:aujourd[''']hui|demain|apr[eè]s[- ]demain|dans\s+\d+\s+(?:jours?|semaines?))\b/gi, '')
      .replace(/\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\s+prochain)?\b/gi, '')
      // Nettoyage ponctuation résiduelle
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[:\-–,]+$/, '')
      .trim()

    if (title.length < 2) continue

    results.push({ title, due_date, due_time, type, priority, raw: line })
  }

  return results
}

export const FORMAT_LABELS: Record<string, string> = {
  video:     'Vidéo',
  visuel:    'Visuel',
  carrousel: 'Carrousel',
  photo:     'Photo',
  animation: 'Animation',
  story:     'Story',
}

export const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  en_cours: 'En cours',
  en_retard: 'En retard',
  termine: 'Terminé',
}

export const VALIDATION_STATUS_LABELS: Record<string, string> = {
  en_cours: 'En cours',
  valide: 'Validé',
  rejete: 'Rejeté',
}

export const POST_STATUS_LABELS: Record<string, string> = {
  en_attente: 'En attente',
  poste: 'Posté',
  non_poste: 'Non posté',
}

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  image: 'Image',
  video: 'Vidéo',
  carousel: 'Carrousel',
  story: 'Story',
  reel: 'Reel',
  visuel: 'Visuel',
  capture: 'Captation',
}

export const STATUS_LABELS: Record<string, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  done: 'Terminé',
  overdue: 'En retard',
}

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Faible',
  medium: 'Moyen',
  high: 'Élevé',
  urgent: 'Urgent',
}

export const ROLE_LABELS: Record<string, string> = {
  ceo: 'CEO',
  manager: 'Manager',
  employee: 'Employé',
}

// ── Organigramme agence de communication ─────────────────────────────────────

export const JOB_TITLE_LABELS: Record<string, string> = {
  // Direction
  directeur_general:       'Directeur Général',
  // Management
  manager:                 'Manager',
  directeur_creatif:       'Directeur Créatif',
  directeur_clientele:     'Directeur de Clientèle',
  directeur_social_media:  'Directeur Social Media',
  directeur_strategie:     'Directeur de Stratégie',
  chef_projet_senior:      'Chef de Projet Senior',
  traffic_manager_senior:  'Traffic Manager Senior',
  // Création
  designer_graphique:      'Designer Graphique',
  motion_designer:         'Motion Designer',
  photographe_videaste:    'Photographe / Vidéaste',
  copywriter:              'Copywriter / Rédacteur',
  developpeur_web:         'Développeur Web',
  // Social Media
  social_media_manager:    'Social Media Manager',
  community_manager:       'Community Manager',
  // Projet & Clientèle
  chef_projet:             'Chef de Projet',
  account_manager:         'Account Manager',
  traffic_manager:         'Traffic Manager',
  // Stratégie
  stratege:                'Stratège / Analyste',
  charge_communication:    'Chargé(e) de Communication',
  // Production
  responsable_production:  'Responsable Production',
  charge_production:       'Chargé de Production',
  cadreur:                 'Cadreur',
  assistant_cadreur:       'Assistant Cadreur',
  // Autre
  stagiaire:               'Stagiaire',
  autre:                   'Autre',
}

/** Détermine le rôle hiérarchique automatiquement depuis le poste */
export const JOB_TITLE_ROLE: Record<string, 'ceo' | 'manager' | 'employee'> = {
  directeur_general:       'ceo',
  manager:                 'manager',
  directeur_creatif:       'manager',
  directeur_clientele:     'manager',
  directeur_social_media:  'manager',
  directeur_strategie:     'manager',
  chef_projet_senior:      'manager',
  traffic_manager_senior:  'manager',
  responsable_production:  'manager',
}

/** Département automatique depuis le poste */
export const JOB_TITLE_DEPT: Record<string, string> = {
  directeur_general:       'Direction',
  manager:                 'Management',
  directeur_creatif:       'Création',
  designer_graphique:      'Création',
  motion_designer:         'Création',
  photographe_videaste:    'Création',
  copywriter:              'Création',
  developpeur_web:         'Création',
  directeur_social_media:  'Social Media',
  social_media_manager:    'Social Media',
  community_manager:       'Social Media',
  directeur_clientele:     'Clientèle',
  account_manager:         'Clientèle',
  charge_communication:    'Clientèle',
  chef_projet_senior:      'Projet',
  chef_projet:             'Projet',
  traffic_manager_senior:  'Projet',
  traffic_manager:         'Projet',
  directeur_strategie:     'Stratégie',
  stratege:                'Stratégie',
  responsable_production:  'Production',
  charge_production:       'Production',
  cadreur:                 'Production',
  assistant_cadreur:       'Production',
}

/** Retourne la liste des utilisateurs assignables selon la hiérarchie */
export function getAssignableUsers<T extends { id: string; role: string }>(
  currentRole: string,
  currentUserId: string,
  users: T[],
): T[] {
  if (currentRole === 'ceo')     return users
  if (currentRole === 'manager') return users.filter(u => u.role === 'employee' || u.id === currentUserId)
  return users.filter(u => u.id === currentUserId)
}
