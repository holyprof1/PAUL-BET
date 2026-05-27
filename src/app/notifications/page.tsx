'use client'
import { useEffect } from 'react'
import { collection, query, where, updateDoc, doc } from 'firebase/firestore'
import { useRouter } from 'next/navigation'
import { db } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Bell, CheckCheck, AlertTriangle, Clock, Info, AlertCircle, Zap } from 'lucide-react'
import { formatDateTime, cn } from '@/lib/utils'
import Link from 'next/link'

const TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string; label: string }> = {
  alarm:    { icon: AlertTriangle, color: 'text-red-600',    bg: 'bg-red-50',    label: 'Alarme' },
  reminder: { icon: Clock,         color: 'text-amber-600',  bg: 'bg-amber-50',  label: 'Rappel' },
  info:     { icon: Info,          color: 'text-blue-600',   bg: 'bg-blue-50',   label: 'Info' },
  warning:  { icon: AlertCircle,   color: 'text-orange-600', bg: 'bg-orange-50', label: 'Avertissement' },
  activity: { icon: Zap,           color: 'text-violet-600', bg: 'bg-violet-50', label: 'Activité' },
}

export default function NotificationsPage() {
  const { user } = useAuthStore()
  const { notifications, markRead, markAllRead } = useNotificationStore()
  const router = useRouter()

  async function handleMarkRead(id: string) {
    await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, id), { read: true })
    markRead(id)
  }

  async function handleNotificationClick(n: (typeof notifications)[number]) {
    if (!n.read) await handleMarkRead(n.id)
    if (n.link) {
      router.push(n.link)
    } else if (n.chat_id) {
      router.push(`/chat?id=${n.chat_id}`)
    } else if (n.task_id) {
      router.push('/tasks')
    }
  }

  async function handleMarkAllRead() {
    if (!user) return
    const unread = notifications.filter(n => !n.read)
    await Promise.all(unread.map(n => updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, n.id), { read: true })))
    markAllRead()
  }

  const unread = notifications.filter(n => !n.read)

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="text-gray-500 mt-1">{unread.length > 0 ? `${unread.length} non lue(s)` : 'Tout est lu'}</p>
        </div>
        {unread.length > 0 && (
          <Button variant="outline" onClick={handleMarkAllRead}>
            <CheckCheck className="h-4 w-4 mr-2" />Tout marquer comme lu
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
          <Bell className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">Aucune notification</p>
          <p className="text-gray-400 text-sm">Vous êtes à jour !</p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map(n => {
            const type = n.type as keyof typeof TYPE_CONFIG
            const config = TYPE_CONFIG[type] || TYPE_CONFIG.info
            const Icon = config.icon
            return (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={cn(
                  'flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition-colors hover:bg-gray-50',
                  n.read ? 'bg-white border-gray-200' : 'bg-blue-50 border-blue-200 hover:bg-blue-100'
                )}
              >
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', config.bg)}>
                  <Icon className={cn('h-5 w-5', config.color)} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn('text-sm font-medium', n.read ? 'text-gray-700' : 'text-gray-900')}>{n.title}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={n.read ? 'secondary' : 'default'}>{config.label}</Badge>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-blue-500" />}
                    </div>
                  </div>
                  <p className="text-sm text-gray-500 mt-0.5">{n.message}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <p className="text-xs text-gray-400">{formatDateTime(n.created_at)}</p>
                    {n.actor_name && (
                      <span className="text-xs text-gray-400">· par <span className="font-medium text-gray-500">{n.actor_name}</span></span>
                    )}
                  </div>
                  {n.link && (
                    <span className="text-xs text-blue-600 mt-1 inline-block">Voir les détails →</span>
                  )}
                  {!n.link && n.task_id && <Link href="/tasks" className="text-xs text-blue-600 hover:underline mt-1 inline-block">Voir la tâche →</Link>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
