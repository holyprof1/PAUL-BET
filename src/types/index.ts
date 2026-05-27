export type UserRole = 'ceo' | 'manager' | 'employee'

export interface User {
  id: string
  email: string
  full_name: string
  role: UserRole
  job_title?: string   // poste précis selon l'organigramme agence
  department?: string  // département d'appartenance
  avatar_url?: string
  created_at: string
  is_active: boolean
  agency_id?: string   // workspace d'appartenance (multi-tenant)
}

// ── SaaS Magnet Technology ────────────────────────────────────────────────────

export type AgencyStatus = 'trial' | 'active' | 'suspended' | 'expired'

export interface Agency {
  id: string
  name: string
  slug: string          // identifiant URL-friendly unique
  email: string         // contact facturation
  phone?: string
  address?: string
  logo_url?: string
  status: AgencyStatus
  plan_id?: string
  subscription_id?: string
  created_at: string
  created_by: string    // uid saas_admin
}

export interface SaasPlan {
  id: string
  name: string          // 'Essai gratuit' | '3 mois' | '6 mois' | '12 mois'
  duration_months: number
  price_ht: number
  tva_rate: number      // 20 par défaut
  price_ttc: number     // calculé
  features: string[]
  is_active: boolean
  is_trial?: boolean    // true = 14 jours gratuits
  updated_at: string
}

export interface Subscription {
  id: string
  agency_id: string
  agency_name: string   // snapshot
  plan_id: string
  plan_name: string     // snapshot
  start_date: string
  end_date: string
  status: 'active' | 'expired' | 'cancelled'
  price_ht: number
  price_ttc: number
  invoice_id?: string
  created_at: string
  created_by: string
}

export interface InvoiceItem {
  description: string
  quantity: number
  unit_price_ht: number
  total_ht: number
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid'

export interface Invoice {
  id: string
  invoice_number: string  // MAG-2026-001
  agency_id: string
  agency_name: string     // snapshot
  subscription_id?: string
  items: InvoiceItem[]
  subtotal_ht: number
  tva_rate: number
  tva_amount: number
  total_ttc: number
  status: InvoiceStatus
  issue_date: string
  due_date: string
  paid_date?: string
  notes?: string
  created_at: string
  created_by: string
}

export interface SaasAdmin {
  id: string
  email: string
  full_name: string
  created_at: string
}

export type AgencyRequestStatus = 'pending' | 'approved' | 'rejected'

export interface AgencyRequest {
  id: string
  agency_name: string
  slug: string
  email: string
  phone?: string
  address?: string
  ceo_name: string
  ceo_email: string
  plan_id: string
  plan_name: string
  message?: string
  status: AgencyRequestStatus
  created_at: string
  reviewed_at?: string
  reviewed_by?: string
}

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'overdue'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type ContentType = 'image' | 'video' | 'carousel' | 'story' | 'reel' | 'visuel' | 'capture'

// Formats pour le calendrier éditorial
export type ContentFormat = 'video' | 'visuel' | 'carrousel' | 'photo' | 'story' | 'animation'

// Statuts calendrier de production
export type ProductionStatus = 'en_cours' | 'en_retard' | 'termine'
export type ValidationStatus = 'en_cours' | 'valide' | 'rejete'
export type PostStatus = 'en_attente' | 'poste' | 'non_poste'

export type TaskSource = 'task' | 'post' | 'story' | 'production' | 'notepad'

export interface Task {
  id: string
  title: string
  description?: string
  status: TaskStatus
  priority: TaskPriority
  assigned_to?: string
  assigned_user?: User
  due_date?: string
  due_time?: string          // HH:MM optionnel — active les rappels heure par heure
  client_id?: string
  client?: Client
  created_by: string
  created_at: string
  updated_at: string
  tags?: string[]
  alarm_sent?: boolean
  reminders_sent?: string[]  // ex: ['d_minus_10','d_minus_5','d_day','h_minus_1',...]
  task_source?: TaskSource   // origine : 'task' | 'post' | 'story' | 'production' | 'notepad'
  editorial_post_id?: string // lien vers le post éditorial (post/story/production)
  production_post_id?: string
  note_session_id?: string   // lien vers la session de notes (notepad)
}

export interface CalendarEvent {
  id: string
  title: string
  start: string
  end?: string
  all_day?: boolean
  color?: string
  type: 'task' | 'shoot' | 'delivery' | 'post' | 'meeting' | 'other'
  client_id?: string
  client?: Client
  task_id?: string
  description?: string
  created_by: string
}

export interface NoteSession {
  id: string
  title: string
  date: string
  created_by: string
  participants?: string[]
}

export interface Note {
  id: string
  session_id: string
  content: string
  created_by: string
  created_at: string
  user?: User
}

export interface Client {
  id: string
  name: string
  logo_url?: string
  contact_email?: string
  contact_name?: string
  color?: string
  created_at: string
  created_by: string
}

export interface ContentItem {
  id: string
  client_id: string
  client?: Client
  type: ContentType
  title: string
  description?: string
  shoot_date?: string
  delivery_date: string
  post_date?: string
  status: TaskStatus
  assigned_to?: string
  assigned_user?: User
  platform?: string
  created_at: string
}

export interface Notification {
  id: string
  user_id: string
  title: string
  message: string
  type: 'alarm' | 'reminder' | 'info' | 'warning' | 'activity'
  read: boolean
  task_id?: string
  chat_id?: string
  link?: string
  actor_name?: string
  actor_uid?: string
  agency_id?: string
  created_at: string
}

// ── Calendrier éditorial ──────────────────────────────────────────────────────
export type SocialNetwork = 'instagram' | 'facebook' | 'tiktok' | 'x' | 'linkedin'

export interface EditorialPost {
  id: string
  client_id: string
  month: string            // "2026-06"
  post_number: number
  title: string
  week: number             // semaine du mois (1-5)
  post_date: string        // YYYY-MM-DD
  post_time: string        // "HH:MM"
  social_networks?: SocialNetwork[]  // réseaux de publication
  format: ContentFormat
  da_description?: string  // orientation direction artistique
  inspiration_link?: string
  reference_image_url?: string  // image de référence uploadée
  caption?: string
  call_to_action?: string
  hashtags?: string
  type?: 'post' | 'story'   // 'post' par défaut si absent
  post_status?: PostStatus   // 'en_attente' | 'poste' | 'non_poste'
  calendar_event_id?: string // ID de l'événement calendrier global lié
  task_id?: string           // ID de la tâche auto-créée pour ce post
  created_by: string
  created_by_name?: string  // nom complet du créateur (stocké à la création)
  created_at: string
}

// ── Chat ─────────────────────────────────────────────────────────────────────
export interface Chat {
  id: string
  participants: string[]
  dm_key: string
  participant_names: Record<string, string>
  participant_avatars: Record<string, string>
  last_message?: string
  last_sender_id?: string
  last_message_at?: string
  unread_counts: Record<string, number>
  created_at: string
}

export interface ChatMessage {
  id: string
  sender_id: string
  sender_name: string
  content: string
  created_at: string
  read_by: string[]
}

// ── Calendrier de production ──────────────────────────────────────────────────
export interface ProductionPost {
  id: string
  editorial_post_id: string
  client_id: string
  month: string
  post_number: number
  // Auto-rempli depuis l'éditorial
  title: string
  format: ContentFormat
  post_date: string
  // Champs manuels
  production_day?: string
  responsible_prod?: string
  responsible_prod_user?: { full_name: string }
  responsible_post_prod?: string
  responsible_post_prod_user?: { full_name: string }
  deadline?: string        // date YYYY-MM-DD
  deadline_time?: string   // "HH:MM"
  production_status: ProductionStatus
  validation_status: ValidationStatus
  comment?: string
  post_status: PostStatus
  task_id?: string         // tâche auto-créée
  delivery_event_id?: string // ID de l'événement "Deadline" dans le calendrier global
  created_at: string
}
