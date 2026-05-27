'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Building2, CreditCard, FileText, LogOut, Inbox, Settings } from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, db } from '@/lib/firebase/client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { COLLECTIONS } from '@/lib/firebase/collections'

export function SaasSidebar() {
  const pathname = usePathname()
  const router   = useRouter()
  const [pendingCount, setPendingCount] = useState(0)

  // Live badge: pending agency requests
  useEffect(() => {
    const q = query(
      collection(db, COLLECTIONS.AGENCY_REQUESTS),
      where('status', '==', 'pending')
    )
    const unsub = onSnapshot(q, snap => setPendingCount(snap.size))
    return unsub
  }, [])

  async function handleSignOut() {
    await signOut(auth)
    document.cookie = 'firebase-session=; path=/; max-age=0'
    window.location.href = '/auth/login'
  }

  const NAV = [
    { href: '/saas-admin/dashboard', label: 'Dashboard',  icon: LayoutDashboard, badge: 0 },
    { href: '/saas-admin/agencies',  label: 'Agences',    icon: Building2,       badge: 0 },
    { href: '/saas-admin/requests',  label: 'Demandes',   icon: Inbox,           badge: pendingCount },
    { href: '/saas-admin/plans',     label: 'Formules',   icon: CreditCard,      badge: 0 },
    { href: '/saas-admin/invoices',  label: 'Factures',   icon: FileText,        badge: 0 },
    { href: '/saas-admin/settings',  label: 'Paramètres', icon: Settings,        badge: 0 },
  ]

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 flex flex-col"
      style={{ width: 220, background: 'var(--bg-elevated)', borderRight: '1px solid var(--border-subtle)' }}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm font-bold"
          style={{ background: 'var(--accent)' }}
        >
          M
        </div>
        <div>
          <p className="text-xs font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>Magnet</p>
          <p className="text-xs leading-tight" style={{ color: 'var(--text-muted)' }}>Technology</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV.map(({ href, label, icon: Icon, badge }) => {
          const active = pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors"
              style={{
                background: active ? 'var(--accent-light)' : 'transparent',
                color:      active ? 'var(--accent)'       : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {badge > 0 && (
                <span
                  className="text-xs font-bold text-white rounded-full w-5 h-5 flex items-center justify-center shrink-0"
                  style={{ background: active ? 'rgba(255,255,255,0.3)' : 'var(--accent)' }}
                >
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-3 pb-4 space-y-1 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="px-3 py-2">
          <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>Super Admin</p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Magnet Technology</p>
        </div>
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors hover:bg-white/5"
          style={{ color: 'var(--text-muted)' }}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Déconnexion
        </button>
      </div>
    </aside>
  )
}
