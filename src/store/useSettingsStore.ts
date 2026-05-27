import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  agencyName:    string
  agencyLogoUrl: string | null
  theme:         'light' | 'dark'

  setAgencyName:    (name: string)         => void
  setAgencyLogoUrl: (url: string | null)   => void
  setTheme:         (theme: 'light' | 'dark') => void
  initTheme:        ()                     => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      agencyName:    '',
      agencyLogoUrl: null,
      theme:         'light',

      setAgencyName:    (agencyName)    => set({ agencyName }),
      setAgencyLogoUrl: (agencyLogoUrl) => set({ agencyLogoUrl }),

      setTheme: (theme) => {
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark')
        }
        set({ theme })
      },

      // Appelé une fois au montage pour synchroniser le DOM avec la valeur persistée
      initTheme: () => {
        const { theme } = get()
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark')
        }
      },
    }),
    {
      name: 'agency-ui-settings',
      // On ne persiste que le thème localement — les infos agence viennent de Firestore
      partialize: (state) => ({ theme: state.theme }),
    }
  )
)
