'use client'
import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage'
import { db, storage } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { useAuthStore } from '@/store/useAuthStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { AppLayout } from '@/components/layout/AppLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Sun, Moon, Building2, Camera, Loader2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Toggle switch ──────────────────────────────────────────────────────────
function ThemeToggle({ value, onChange }: { value: 'light' | 'dark'; onChange: (v: 'light' | 'dark') => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() => onChange('light')}
        className={cn(
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border-2 transition-all',
          value === 'light'
            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
            : 'border-gray-200 text-gray-500 hover:border-gray-300'
        )}
      >
        <Sun className="h-4 w-4" />
        Jour
        {value === 'light' && <Check className="h-3.5 w-3.5" />}
      </button>
      <button
        onClick={() => onChange('dark')}
        className={cn(
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border-2 transition-all',
          value === 'dark'
            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
            : 'border-gray-200 text-gray-500 hover:border-gray-300'
        )}
      >
        <Moon className="h-4 w-4" />
        Nuit
        {value === 'dark' && <Check className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

// ── Section card ───────────────────────────────────────────────────────────
function Section({ icon: Icon, title, description, children }: {
  icon: React.ElementType; title: string; description?: string; children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
          <Icon className="h-4.5 w-4.5 text-gray-600" style={{ width: 18, height: 18 }} />
        </div>
        <div>
          <p className="font-semibold text-gray-900 text-sm">{title}</p>
          {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
        </div>
      </div>
      <div className="px-6 py-6">{children}</div>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { user, agencyId, loading: authLoading } = useAuthStore()
  const { agencyName, agencyLogoUrl, theme, setAgencyName, setAgencyLogoUrl, setTheme } = useSettingsStore()
  const router = useRouter()

  // ── Agence form ──
  const [agName,        setAgName]        = useState(agencyName)
  const [agLogoPreview, setAgLogoPreview] = useState<string>(agencyLogoUrl || '')
  const [agLogoFile,    setAgLogoFile]    = useState<File | null>(null)
  const [savingAgency,  setSavingAgency]  = useState(false)
  const agLogoRef = useRef<HTMLInputElement>(null)

  // Sync form when store loads (e.g. after Firestore fetch in AppLayout)
  useEffect(() => {
    setAgName(agencyName)
    setAgLogoPreview(agencyLogoUrl || '')
  }, [agencyName, agencyLogoUrl])

  // ── CEO guard — redirect non-CEO users ──
  useEffect(() => {
    if (!authLoading && user && user.role !== 'ceo') {
      router.replace('/dashboard')
    }
  }, [user, authLoading, router])

  // ── Image picker ──
  function pickAgencyLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) return toast.error('Image trop lourde (max 5 Mo)')
    setAgLogoFile(f)
    setAgLogoPreview(URL.createObjectURL(f))
  }

  // ── Upload helper ──
  async function uploadFile(file: File, path: string): Promise<string> {
    const storageRef = ref(storage, path)
    return new Promise((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file)
      task.on('state_changed', null,
        (err) => reject(err),
        async () => resolve(await getDownloadURL(task.snapshot.ref))
      )
    })
  }

  // ── Save agency settings ──
  async function saveAgency() {
    if (!agName.trim()) return toast.error('Le nom de l\'agence est requis')
    if (!agencyId) return toast.error('Agence introuvable — veuillez vous reconnecter')
    setSavingAgency(true)
    try {
      let logoUrl = agLogoPreview && !agLogoFile ? agLogoPreview : (agencyLogoUrl || '')
      if (agLogoFile) {
        logoUrl = await uploadFile(agLogoFile, `settings/agency-logo/${agencyId}/${Date.now()}_${agLogoFile.name}`)
      }
      await setDoc(doc(db, COLLECTIONS.SETTINGS, agencyId), {
        name:       agName.trim(),
        logo_url:   logoUrl || null,
        updated_at: serverTimestamp(),
      }, { merge: true })
      setAgencyName(agName.trim())
      setAgencyLogoUrl(logoUrl || null)
      setAgLogoFile(null)
      toast.success('Paramètres agence sauvegardés ✅')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de la sauvegarde')
    } finally {
      setSavingAgency(false)
    }
  }

  // Don't render anything while redirecting non-CEO users
  if (!authLoading && user && user.role !== 'ceo') return null

  return (
    <AppLayout>
      <div className="max-w-2xl space-y-6">

        {/* ── Header ── */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Paramètres de l'agence</h1>
          <p className="text-gray-500 text-sm mt-1">Configurez le nom, le logo et l'apparence de votre agence</p>
        </div>

        {/* ── Section Agence ── */}
        <Section icon={Building2} title="Agence" description="Informations affichées dans toute l'application">

          {/* Logo */}
          <div className="mb-5">
            <p className="text-sm font-medium text-gray-700 mb-3">Logo de l'agence</p>
            <div className="flex items-center gap-4">
              <div className="relative group">
                {agLogoPreview ? (
                  <img
                    src={agLogoPreview}
                    alt="Logo"
                    className="w-20 h-20 rounded-2xl object-cover border-2 border-gray-200"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-blue-600 flex items-center justify-center border-2 border-gray-200">
                    <span className="text-white font-bold text-2xl">
                      {agName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
                <button
                  onClick={() => agLogoRef.current?.click()}
                  className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Camera className="h-5 w-5 text-white" />
                </button>
              </div>
              <div>
                <Button variant="outline" size="sm" onClick={() => agLogoRef.current?.click()}>
                  <Camera className="h-3.5 w-3.5 mr-1.5" />
                  Changer le logo
                </Button>
                <p className="text-xs text-gray-400 mt-1.5">PNG, JPG, WebP — max 5 Mo</p>
              </div>
              <input ref={agLogoRef} type="file" accept="image/*" className="hidden" onChange={pickAgencyLogo} />
            </div>
          </div>

          {/* Nom */}
          <div className="mb-5">
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Nom de l'agence</label>
            <Input
              value={agName}
              onChange={e => setAgName(e.target.value)}
              placeholder="Ex: MonAgence Studio"
              className="max-w-sm"
            />
          </div>

          <Button onClick={saveAgency} disabled={savingAgency}>
            {savingAgency ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Sauvegarde…</> : 'Sauvegarder'}
          </Button>
        </Section>

        {/* ── Section Apparence ── */}
        <Section icon={Sun} title="Apparence" description="Mode d'affichage de l'interface">
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Mode d'affichage</p>
              <ThemeToggle value={theme} onChange={setTheme} />
            </div>
            <p className="text-xs text-gray-400">
              La préférence est sauvegardée localement sur cet appareil.
            </p>
          </div>
        </Section>

      </div>
    </AppLayout>
  )
}
