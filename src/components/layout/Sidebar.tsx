'use client'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, CheckSquare, Calendar, FileText,
  Users, Settings, Bell, Building2, LogOut, MessageSquare,
  BarChart2, ChevronRight,
} from 'lucide-react'
import { cn, getInitials } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useChatStore } from '@/store/useChatStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase/client'

const navItems = [
  { href: '/dashboard',     label: 'Tableau de bord', icon: LayoutDashboard },
  { href: '/tasks',         label: 'Tâches',          icon: CheckSquare },
  { href: '/calendar',      label: 'Calendrier',      icon: Calendar },
  { href: '/notepad',       label: 'Bloc-note',       icon: FileText },
  { href: '/clients',       label: 'Clients',         icon: Building2 },
  { href: '/team',          label: 'Équipe',          icon: Users },
  { href: '/notifications', label: 'Notifications',   icon: Bell },
  { href: '/chat',          label: 'Chat',            icon: MessageSquare },
  { href: '/reports',       label: 'Rapports',        icon: BarChart2 },
]

const adminItems = [
  { href: '/admin',    label: 'Administration',    icon: Settings  },
  { href: '/settings', label: 'Paramètres agence', icon: Building2 },
]

const sidebarVariants = {
  collapsed: { width: 72 },
  expanded:  { width: 220 },
}

const labelVariants = {
  collapsed: { opacity: 0, x: -8, width: 0 },
  expanded:  { opacity: 1, x:  0, width: 'auto' },
}

const agencyNameVariants = {
  collapsed: { opacity: 0, width: 0, marginLeft: 0 },
  expanded:  { opacity: 1, width: 'auto', marginLeft: 10 },
}

interface NavLinkProps {
  href:     string
  label:    string
  icon:     React.ElementType
  index:    number
  expanded: boolean
  state:    string
  active:   boolean
  badge:    number
}

function NavLink({ href, label, icon: Icon, index, expanded, state, active, badge }: NavLinkProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3, ease: 'easeOut' }}
    >
      <Link
        href={href}
        title={expanded ? undefined : label}
        className="group relative flex items-center rounded-xl overflow-hidden"
        style={{ height: 40, justifyContent: expanded ? 'flex-start' : 'center' }}
      >
        {/* Active background pill */}
        {active && (
          <motion.div
            layoutId="activeNavPill"
            className="absolute inset-0 rounded-xl"
            style={{ background: 'var(--accent)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          />
        )}

        {/* Hover background */}
        {!active && (
          <motion.div
            className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100"
            style={{ background: 'var(--accent-light)' }}
            transition={{ duration: 0.15 }}
          />
        )}

        {/* Icon */}
        <div className="relative z-10 shrink-0 flex items-center justify-center" style={{ width: 40, height: 40 }}>
          <Icon
            className="h-[18px] w-[18px] transition-colors duration-150"
            style={{ color: active ? '#fff' : 'var(--text-secondary)' }}
          />
          <AnimatePresence>
            {badge > 0 && !expanded && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                className="absolute top-1 right-1 text-white text-[10px] font-bold rounded-full flex items-center justify-center"
                style={{ width: 15, height: 15, backgroundColor: '#ef4444', zIndex: 10 }}
              >
                {badge > 9 ? '9+' : badge}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Label */}
        <motion.span
          variants={labelVariants}
          animate={state}
          transition={{ duration: 0.2, ease: 'easeInOut' }}
          className="relative z-10 text-sm font-medium whitespace-nowrap overflow-hidden"
          style={{ color: active ? '#fff' : 'var(--text-secondary)' }}
        >
          {label}
        </motion.span>

        {/* Badge (expanded) */}
        <AnimatePresence>
          {badge > 0 && expanded && (
            <motion.span
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              className="relative z-10 ml-auto mr-2 text-white text-[10px] font-bold rounded-full flex items-center justify-center"
              style={{ width: 18, height: 18, backgroundColor: '#ef4444', flexShrink: 0 }}
            >
              {badge > 9 ? '9+' : badge}
            </motion.span>
          )}
        </AnimatePresence>

        {/* Tooltip (collapsed only) */}
        {!expanded && (
          <span
            className="pointer-events-none absolute left-full ml-3 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity"
            style={{
              background: 'var(--text-primary)',
              color: 'var(--bg-surface)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              zIndex: 50,
            }}
          >
            {label}
          </span>
        )}
      </Link>
    </motion.div>
  )
}

export function Sidebar() {
  const [expanded, setExpanded] = useState(false)
  const pathname = usePathname()
  const router   = useRouter()
  const { user } = useAuthStore()
  const { unreadCount } = useNotificationStore()
  const { unreadCount: chatUnread } = useChatStore()
  const { agencyName, agencyLogoUrl } = useSettingsStore()

  const state = expanded ? 'expanded' : 'collapsed'

  async function handleLogout() {
    await signOut(auth)
    document.cookie = 'firebase-session=; path=/; max-age=0'
    router.push('/auth/login')
  }

  return (
    <>
      <motion.aside
        variants={sidebarVariants}
        animate={state}
        initial={false}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed left-0 top-0 h-screen z-40 flex flex-col items-center"
        style={{
          background: 'var(--bg-surface)',
          borderRight: '1px solid var(--border-subtle)',
          boxShadow: '2px 0 20px rgba(0,0,0,0.06)',
          overflow: 'hidden',
        }}
      >
        {/* ── Logo + toggle ── */}
        <div
          className="w-full flex items-center py-4 shrink-0"
          style={{
            borderBottom: '1px solid var(--border-subtle)',
            justifyContent: expanded ? 'space-between' : 'center',
            paddingLeft: expanded ? 14 : 0,
            paddingRight: expanded ? 10 : 0,
          }}
        >
          <div className="flex items-center min-w-0">
            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
              {agencyLogoUrl ? (
                <img
                  src={agencyLogoUrl}
                  alt={agencyName}
                  className="shrink-0 object-cover"
                  style={{ width: 36, height: 36, borderRadius: 10, boxShadow: '0 2px 8px var(--accent-glow)' }}
                />
              ) : (
                <div
                  className="shrink-0 flex items-center justify-center"
                  style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent)', boxShadow: '0 4px 12px var(--accent-glow)' }}
                >
                  <span className="text-white font-bold text-sm">
                    {agencyName.charAt(0).toUpperCase()}
                  </span>
                </div>
              )}
            </motion.div>

            <motion.span
              variants={agencyNameVariants}
              animate={state}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className="text-sm font-semibold truncate overflow-hidden whitespace-nowrap"
              style={{ color: 'var(--text-primary)', maxWidth: 110 }}
            >
              {agencyName}
            </motion.span>
          </div>

          {/* Toggle button */}
          <motion.button
            onClick={() => setExpanded(v => !v)}
            title={expanded ? 'Réduire' : 'Agrandir'}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="shrink-0 flex items-center justify-center rounded-lg transition-colors hover:opacity-80"
            style={{
              width: 26,
              height: 26,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              marginLeft: expanded ? 0 : -2,
            }}
          >
            <motion.div
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            >
              <ChevronRight className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} />
            </motion.div>
          </motion.button>
        </div>

        {/* ── Navigation ── */}
        <nav
          className="flex-1 flex flex-col w-full"
          style={{ padding: '8px 8px', gap: 2, overflow: 'hidden' }}
        >
          {navItems.map((item, i) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/')
            const badge  = item.href === '/notifications' && unreadCount > 0
              ? unreadCount
              : item.href === '/chat' && chatUnread > 0
              ? chatUnread
              : 0
            return (
              <NavLink
                key={item.href}
                {...item}
                index={i}
                expanded={expanded}
                state={state}
                active={active}
                badge={badge}
              />
            )
          })}

          {user?.role === 'ceo' && (
            <>
              <motion.div
                animate={{ width: expanded ? '85%' : 32 }}
                transition={{ duration: 0.25 }}
                className="my-2 mx-auto"
                style={{ height: 1, background: 'var(--border-subtle)' }}
              />
              {adminItems.map((item, i) => {
                const active = pathname === item.href || pathname.startsWith(item.href + '/')
                return (
                  <NavLink
                    key={item.href}
                    {...item}
                    index={navItems.length + i}
                    expanded={expanded}
                    state={state}
                    active={active}
                    badge={0}
                  />
                )
              })}
            </>
          )}
        </nav>

        {/* ── User + Logout ── */}
        <div
          className="w-full shrink-0 flex flex-col gap-2"
          style={{
            borderTop: '1px solid var(--border-subtle)',
            padding: expanded ? '12px 14px' : '12px 0',
            alignItems: expanded ? 'flex-start' : 'center',
          }}
        >
          <div
            className="flex items-center gap-3 w-full"
            style={{ justifyContent: expanded ? 'flex-start' : 'center' }}
          >
            <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
              <Avatar className="shrink-0" style={{ width: 34, height: 34, borderRadius: 10 }}>
                <AvatarImage src={user?.avatar_url} style={{ borderRadius: 10 }} />
                <AvatarFallback style={{ borderRadius: 10, background: 'var(--accent-light)', color: 'var(--accent)', fontWeight: 700, fontSize: 12 }}>
                  {getInitials(user?.full_name || 'U')}
                </AvatarFallback>
              </Avatar>
            </motion.div>

            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.18 }}
                  className="flex-1 min-w-0"
                >
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                    {user?.full_name}
                  </p>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {user?.role === 'ceo' ? 'CEO' : user?.role === 'manager' ? 'Manager' : 'Employé'}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {expanded && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.15 }}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={handleLogout}
                  title="Déconnexion"
                  className="shrink-0 flex items-center justify-center rounded-lg transition-colors hover:bg-red-50"
                  style={{ width: 30, height: 30 }}
                >
                  <LogOut className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {!expanded && (
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleLogout}
              title="Déconnexion"
              className="group relative flex items-center justify-center rounded-xl transition-colors hover:bg-red-50"
              style={{ width: 40, height: 34 }}
            >
              <LogOut className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
              <span
                className="pointer-events-none absolute left-full ml-3 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ background: 'var(--text-primary)', color: 'var(--bg-surface)', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 50 }}
              >
                Déconnexion
              </span>
            </motion.button>
          )}
        </div>
      </motion.aside>

      {/* Décalage du contenu principal animé */}
      <style>{`
        main {
          margin-left: ${expanded ? 220 : 72}px !important;
          transition: margin-left 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
      `}</style>
    </>
  )
}
