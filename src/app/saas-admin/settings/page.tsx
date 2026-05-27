'use client'
import { useRef, useState } from 'react'
import { useAuthStore } from '@/store/useAuthStore'
import { doc, updateDoc } from 'firebase/firestore'
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage'
import { db, auth, storage } from '@/lib/firebase/client'
import { COLLECTIONS } from '@/lib/firebase/collections'
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth'
import { toast } from 'sonner'
import { User, Lock, Shield, Save, Camera, Loader2 } from 'lucide-react'
import Image from 'next/image'

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
    >
      <div
        className="flex items-center gap-2 px-5 py-4 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Icon className="h-4 w-4" style={{ color: 'var(--accent)' }} />
        <h2 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

function Field({
  label, value, onChange, type = 'text', placeholder, disabled,
}: {
  label: string; value: string; onChange?: (v: string) => void
  type?: string; placeholder?: string; disabled?: boolean
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={e => onChange?.(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition-all"
        style={{
          background: 'var(--bg-base)',
          border: '1.5px solid var(--border-subtle)',
          color: disabled ? 'var(--text-muted)' : 'var(--text-primary)',
          cursor: disabled ? 'not-allowed' : 'text',
          opacity: disabled ? 0.6 : 1,
        }}
        onFocus={e => { if (!disabled) e.currentTarget.style.borderColor = 'var(--accent)' }}
        onBlur={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)' }}
      />
    </div>
  )
}

export default function SettingsPage() {
  const { user } = useAuthStore()

  // Profile
  const [fullName,      setFullName]      = useState(user?.full_name ?? '')
  const [photoUrl,      setPhotoUrl]      = useState(user?.avatar_url ?? '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Password
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword,     setNewPassword]      = useState('')
  const [confirmPassword, setConfirmPassword]  = useState('')
  const [savingPassword,  setSavingPassword]   = useState(false)

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !user) return

    // Validation
    if (!file.type.startsWith('image/')) { toast.error('Fichier invalide — image requise'); return }
    if (file.size > 5 * 1024 * 1024)    { toast.error('Image trop lourde (max 5 Mo)'); return }

    setUploadingPhoto(true)
    try {
      const storageRef = ref(storage, `saas-admins/${user.id}/avatar_${Date.now()}`)
      const task = uploadBytesResumable(storageRef, file)

      const url = await new Promise<string>((resolve, reject) => {
        task.on('state_changed', null, reject, async () => {
          resolve(await getDownloadURL(task.snapshot.ref))
        })
      })

      // Sauvegarde dans Firestore
      await updateDoc(doc(db, COLLECTIONS.SAAS_ADMINS, user.id), { avatar_url: url })
      setPhotoUrl(url)
      toast.success('Photo mise à jour')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de l\'upload')
    } finally {
      setUploadingPhoto(false)
      // Reset input pour pouvoir re-sélectionner le même fichier
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSaveProfile() {
    if (!user) return
    setSavingProfile(true)
    try {
      await updateDoc(doc(db, COLLECTIONS.SAAS_ADMINS, user.id), {
        full_name: fullName.trim(),
      })
      toast.success('Profil mis à jour')
    } catch (err) {
      console.error(err)
      toast.error('Erreur lors de la mise à jour')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword() {
    if (!user || !auth.currentUser) return
    if (newPassword !== confirmPassword) { toast.error('Les mots de passe ne correspondent pas'); return }
    if (newPassword.length < 8)          { toast.error('Le mot de passe doit faire au moins 8 caractères'); return }

    setSavingPassword(true)
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword)
      await reauthenticateWithCredential(auth.currentUser, credential)
      await updatePassword(auth.currentUser, newPassword)
      toast.success('Mot de passe modifié avec succès')
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
    } catch (err: unknown) {
      const code = (err as { code?: string }).code
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        toast.error('Mot de passe actuel incorrect')
      } else {
        toast.error('Erreur lors du changement de mot de passe')
      }
    } finally {
      setSavingPassword(false)
    }
  }

  const initials = (user?.full_name ?? 'A').charAt(0).toUpperCase()

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Paramètres</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>Gérez votre compte Super Admin</p>
      </div>

      {/* Profile */}
      <Section title="Profil" icon={User}>
        <div className="space-y-4">

          {/* Avatar avec bouton upload */}
          <div className="flex items-center gap-5 mb-2">
            <div className="relative group">
              {/* Avatar */}
              <div className="w-20 h-20 rounded-2xl overflow-hidden flex items-center justify-center text-white text-2xl font-bold shrink-0"
                style={{ background: photoUrl ? 'transparent' : 'var(--accent)' }}>
                {photoUrl
                  ? <Image src={photoUrl} alt="Avatar" width={80} height={80} className="w-full h-full object-cover" unoptimized />
                  : initials
                }
              </div>

              {/* Overlay au survol */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="absolute inset-0 rounded-2xl flex items-center justify-center transition-opacity"
                style={{
                  background: 'rgba(0,0,0,0.55)',
                  opacity: 0,
                }}
                onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
                onMouseLeave={e => (e.currentTarget.style.opacity = '0')}
              >
                {uploadingPhoto
                  ? <Loader2 className="h-6 w-6 text-white animate-spin" />
                  : <Camera className="h-6 w-6 text-white" />
                }
              </button>
            </div>

            <div>
              <p className="font-semibold text-base" style={{ color: 'var(--text-primary)' }}>{user?.full_name}</p>
              <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>Super Admin · Magnet Technology</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent)', background: 'var(--accent-light)' }}
              >
                {uploadingPhoto
                  ? <><Loader2 className="h-3 w-3 animate-spin" /> Upload…</>
                  : <><Camera className="h-3 w-3" /> Changer la photo</>
                }
              </button>
            </div>
          </div>

          {/* Input file caché */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handlePhotoChange}
          />

          <Field label="Nom complet" value={fullName} onChange={setFullName} placeholder="Votre nom" />
          <Field label="Email" value={user?.email ?? ''} disabled placeholder="contact@magnet-techci.com" />

          <button
            onClick={handleSaveProfile}
            disabled={savingProfile || !fullName.trim()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
            style={{
              background: 'var(--accent)',
              boxShadow: savingProfile ? 'none' : '0 4px 12px var(--accent-glow)',
              opacity: (savingProfile || !fullName.trim()) ? 0.6 : 1,
            }}
          >
            <Save className="h-4 w-4" />
            {savingProfile ? 'Sauvegarde…' : 'Sauvegarder'}
          </button>
        </div>
      </Section>

      {/* Security */}
      <Section title="Sécurité" icon={Lock}>
        <div className="space-y-4">
          <Field label="Mot de passe actuel" type="password" value={currentPassword} onChange={setCurrentPassword} placeholder="••••••••" />
          <Field label="Nouveau mot de passe" type="password" value={newPassword} onChange={setNewPassword} placeholder="Minimum 8 caractères" />
          <Field label="Confirmer le nouveau mot de passe" type="password" value={confirmPassword} onChange={setConfirmPassword} placeholder="••••••••" />

          {newPassword && confirmPassword && newPassword !== confirmPassword && (
            <p className="text-xs" style={{ color: '#ef4444' }}>Les mots de passe ne correspondent pas.</p>
          )}

          <button
            onClick={handleChangePassword}
            disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword || newPassword !== confirmPassword}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
            style={{
              background: 'var(--accent)',
              boxShadow: savingPassword ? 'none' : '0 4px 12px var(--accent-glow)',
              opacity: (savingPassword || !currentPassword || !newPassword || newPassword !== confirmPassword) ? 0.5 : 1,
            }}
          >
            <Lock className="h-4 w-4" />
            {savingPassword ? 'Modification…' : 'Changer le mot de passe'}
          </button>
        </div>
      </Section>

      {/* Info */}
      <Section title="Informations système" icon={Shield}>
        <div className="space-y-3 text-sm">
          {[
            { label: 'Rôle',          value: 'Super Admin' },
            { label: 'Organisation',  value: 'Magnet Technology' },
            { label: 'UID Firebase',  value: user?.id, mono: true },
            { label: 'Version app',   value: '1.0.0' },
          ].map(({ label, value, mono }, i, arr) => (
            <div key={label}
              className={`flex items-center justify-between py-2 ${i < arr.length - 1 ? 'border-b' : ''}`}
              style={{ borderColor: 'var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-muted)' }}>{label}</span>
              <span className={mono ? 'text-xs font-mono' : 'font-semibold'} style={{ color: 'var(--text-muted)' }}>
                {value}
              </span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
