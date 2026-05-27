import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: "Magnet Technology — Agency Task Manager",
  description: "Plateforme SaaS de gestion d'agence de communication par Magnet Technology",
}

// Exécuté avant le premier rendu — évite le flash de mauvais thème
const themeInitScript = `(function(){try{var s=localStorage.getItem('agency-ui-settings');if(s){var d=JSON.parse(s);if(d&&d.state&&d.state.theme==='dark')document.documentElement.classList.add('dark')}}catch(e){}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
