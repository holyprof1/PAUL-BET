'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, db } from '@/lib/firebase/client'
import { doc, getDoc } from 'firebase/firestore'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { SaasLayout } from '@/components/saas/layout/SaasLayout'
import { useAuthStore } from '@/store/useAuthStore'
import { useSettingsStore } from '@/store/useSettingsStore'

export default function SaasAdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const { isSaasAdmin, setIsSaasAdmin, setLoading, setFirebaseUid } = useAuthStore()
  const { initTheme } = useSettingsStore()

  useEffect(() => { initTheme() }, [])

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        router.push('/auth/login')
        return
      }
      // Vérifier que c'est bien un saas_admin
      const snap = await getDoc(doc(db, COLLECTIONS.SAAS_ADMINS, firebaseUser.uid))
      if (!snap.exists()) {
        // Pas un saas_admin → renvoyer vers l'app agence
        router.push('/dashboard')
        return
      }
      setFirebaseUid(firebaseUser.uid)
      setIsSaasAdmin(true)
      setLoading(false)
    })
    return () => unsub()
  }, [router, setIsSaasAdmin, setLoading])

  return <SaasLayout>{children}</SaasLayout>
}
