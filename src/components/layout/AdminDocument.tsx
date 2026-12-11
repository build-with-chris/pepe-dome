import { ClerkProvider } from '@clerk/nextjs'
import I18nProvider from '@/components/layout/I18nProvider'
import { fontClasses } from '@/components/layout/site-fonts'
import { skipClerkInDev } from '@/lib/clerk-dev'

/**
 * Admin-Bereich: eigenes Geruest mit Clerk, ohne Navigation und Fusszeile.
 * Die bringt AdminShell selbst mit.
 *
 * Bewusst ohne Einwilligungsbanner und ohne Analytics: Aufrufe der Redaktion
 * im Admin sind keine Besuche und gehoeren nicht in die Statistik.
 */
export function AdminDocument({ children }: Readonly<{ children: React.ReactNode }>) {
  const inhalt = <I18nProvider>{children}</I18nProvider>

  // Clerk 7 verlangt den ClerkProvider innerhalb von <body>, nicht um <html>.
  // Das Abmelde-Ziel steht hier, weil Clerk 7 afterSignOutUrl am UserButton
  // nicht mehr kennt.
  return (
    <html lang="de" className={fontClasses} data-scroll-behavior="smooth">
      <body className="antialiased">
        {skipClerkInDev ? inhalt : <ClerkProvider afterSignOutUrl="/">{inhalt}</ClerkProvider>}
      </body>
    </html>
  )
}
