import { create } from 'zustand'
import { User } from '@/types'

interface AuthState {
  user: User | null
  firebaseUid: string | null
  loading: boolean
  // ── Multi-tenant / SaaS ──────────────────────────────────────────────────
  agencyId: string | null       // workspace courant de l'utilisateur
  isSaasAdmin: boolean          // true = compte Magnet Technology
  setUser: (user: User | null) => void
  setFirebaseUid: (uid: string | null) => void
  setLoading: (loading: boolean) => void
  setAgencyId: (agencyId: string | null) => void
  setIsSaasAdmin: (v: boolean) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  firebaseUid: null,
  loading: true,
  agencyId: null,
  isSaasAdmin: false,
  setUser: (user) => set({ user }),
  setFirebaseUid: (firebaseUid) => set({ firebaseUid }),
  setLoading: (loading) => set({ loading }),
  setAgencyId: (agencyId) => set({ agencyId }),
  setIsSaasAdmin: (isSaasAdmin) => set({ isSaasAdmin }),
}))
