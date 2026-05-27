'use client'
import { SaasSidebar } from './SaasSidebar'
import { Toaster } from 'sonner'

export function SaasLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--bg-base)' }}>
      <SaasSidebar />
      <main className="min-h-screen" style={{ marginLeft: 220 }}>
        <div className="p-6">
          {children}
        </div>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  )
}
