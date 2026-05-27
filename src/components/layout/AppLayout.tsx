'use client'
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, db } from '@/lib/firebase/client'
import { doc, getDoc, setDoc, collection, query, where, onSnapshot } from 'firebase/firestore'
import { COLLECTIONS, convertDoc } from '@/lib/firebase/collections'
import { Sidebar } from './Sidebar'
import { useAuthStore } from '@/store/useAuthStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useChatStore } from '@/store/useChatStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { User, Notification } from '@/types'
import { Toaster } from 'sonner'

// Déployé une seule fois par session navigateur
const rulesDeploy = { done: false }

export function AppLayout({ children, fullWidth }: { children: React.ReactNode; fullWidth?: boolean }) {
  const { setUser, setFirebaseUid, setLoading, setAgencyId, setIsSaasAdmin, agencyId } = useAuthStore()
  const { setNotifications } = useNotificationStore()
  const { setUnreadCount: setChatUnread } = useChatStore()
  const { setAgencyName, setAgencyLogoUrl, initTheme, theme } = useSettingsStore()
  const router = useRouter()
  const unsubNotifRef = useRef<(() => void) | null>(null)
  const unsubChatsRef = useRef<(() => void) | null>(null)
  const notifIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Synchronise le thème DOM à chaque changement (toggle dark/light)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  // Applique le thème persisté dès le montage (évite le flash)
  useEffect(() => { initTheme() }, [])

  // Charge les paramètres agence depuis Firestore — isolé par agencyId
  useEffect(() => {
    // Réinitialise le nom/logo à chaque changement d'agence pour éviter les fuites entre agences
    setAgencyName('')
    setAgencyLogoUrl(null)
    if (!agencyId) return
    getDoc(doc(db, COLLECTIONS.SETTINGS, agencyId)).then(snap => {
      if (snap.exists()) {
        const data = snap.data()
        if (data.name)     setAgencyName(data.name)
        if (data.logo_url) setAgencyLogoUrl(data.logo_url)
      }
      // Pas de settings pour cette agence → nom/logo vides (normal pour une nouvelle agence)
    }).catch(() => null)
  }, [agencyId])

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      // Toujours annuler les anciens listeners avant d'en créer de nouveaux
      unsubNotifRef.current?.()
      unsubNotifRef.current = null
      unsubChatsRef.current?.()
      unsubChatsRef.current = null
      if (notifIntervalRef.current) {
        clearInterval(notifIntervalRef.current)
        notifIntervalRef.current = null
      }

      if (!firebaseUser) {
        setUser(null)
        setFirebaseUid(null)
        setAgencyId(null)
        setIsSaasAdmin(false)
        setLoading(false)
        document.cookie = 'firebase-session=; path=/; max-age=0'
        router.push('/auth/login')
        return
      }

      setFirebaseUid(firebaseUser.uid)

      // Set session cookie for proxy
      const token = await firebaseUser.getIdToken()
      document.cookie = `firebase-session=${token}; path=/; max-age=3600`

      // Déployer les règles Firestore/Storage une seule fois par session
      if (!rulesDeploy.done) {
        rulesDeploy.done = true
        fetch('/api/admin/deploy-rules', { method: 'POST' }).catch(() => null)
      }

      // ── Vérifier si c'est un admin SaaS Magnet Technology ───────────────
      const saasAdminDoc = await getDoc(doc(db, COLLECTIONS.SAAS_ADMINS, firebaseUser.uid))
      if (saasAdminDoc.exists()) {
        setIsSaasAdmin(true)
        setAgencyId(null)
        setLoading(false)
        // Rediriger vers le dashboard SaaS si pas déjà dessus
        if (!window.location.pathname.startsWith('/saas-admin')) {
          router.push('/saas-admin/dashboard')
        }
        return
      }

      // ── Charger le profil utilisateur agence ─────────────────────────────
      const userDoc = await getDoc(doc(db, COLLECTIONS.USERS, firebaseUser.uid))
      if (userDoc.exists()) {
        const userData = convertDoc<User>(userDoc.id, userDoc.data())
        setUser(userData)
        setAgencyId(userData.agency_id ?? null)
      } else {
        // Bootstrap : premier compte CEO créé directement dans Firebase Auth
        // sans passer par l'API create-user → on crée le document Firestore
        const bootstrapData = {
          email:      firebaseUser.email || '',
          full_name:  firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'CEO',
          role:       'ceo' as const,
          job_title:  undefined,
          department: undefined,
          avatar_url: firebaseUser.photoURL || undefined,
          is_active:  true,
          created_at: new Date().toISOString(),
          agency_id:  undefined,
        }
        await setDoc(doc(db, COLLECTIONS.USERS, firebaseUser.uid), bootstrapData)
        setUser({ id: firebaseUser.uid, ...bootstrapData })
        setAgencyId(null)
      }
      setLoading(false)

      // Déclenche la vérification des notifications (tâches en retard, rappels)
      const triggerNotifications = async () => {
        try {
          const freshToken = await firebaseUser.getIdToken()
          await fetch('/api/notifications/trigger', {
            method: 'POST',
            headers: { 'x-firebase-token': freshToken },
          })
        } catch { /* silencieux */ }
      }
      // Appel immédiat à la connexion, puis toutes les 5 minutes
      triggerNotifications()
      notifIntervalRef.current = setInterval(triggerNotifications, 5 * 60 * 1000)

      // Subscribe to notifications in real time (sans orderBy pour éviter les index composites)
      const notifQuery = query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        where('user_id', '==', firebaseUser.uid)
      )
      // Badge non-lus du chat
      const chatsQuery = query(
        collection(db, 'chats'),
        where('user_id', '==', firebaseUser.uid)
      )
      // On utilise array-contains pour les chats
      const chatsQ = query(collection(db, 'chats'), where('participants', 'array-contains', firebaseUser.uid))
      unsubChatsRef.current = onSnapshot(chatsQ, snap => {
        let total = 0
        snap.docs.forEach(d => {
          const data = d.data()
          total += (data.unread_counts?.[firebaseUser.uid] || 0)
        })
        setChatUnread(total)
      }, () => {
        unsubChatsRef.current?.()
        unsubChatsRef.current = null
      })

      unsubNotifRef.current = onSnapshot(
        notifQuery,
        (snap) => {
          const notifs = snap.docs
            .map(d => convertDoc<Notification>(d.id, d.data()))
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .slice(0, 50)
          setNotifications(notifs)
        },
        () => {
          // Erreur silencieuse — évite le crash si les permissions expirent
          unsubNotifRef.current?.()
          unsubNotifRef.current = null
        }
      )
    })

    return () => {
      unsubAuth()
      unsubNotifRef.current?.()
      unsubNotifRef.current = null
      unsubChatsRef.current?.()
      unsubChatsRef.current = null
      if (notifIntervalRef.current) {
        clearInterval(notifIntervalRef.current)
        notifIntervalRef.current = null
      }
    }
  }, [setUser, setFirebaseUid, setLoading, setNotifications, router])

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--bg-base)' }}>
      <Sidebar />
      <main className="min-h-screen" style={{ marginLeft: 72 }}>
        <div key={typeof window !== 'undefined' ? window.location.pathname : ''} className={`animate-page-enter ${fullWidth ? 'px-4 py-4' : 'p-6'}`}>
          {children}
        </div>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  )
}
