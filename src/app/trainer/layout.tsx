import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminDocument } from '@/components/layout/AdminDocument'
import TrainerShell from '@/components/trainer/TrainerShell'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { seitenZugang } from '@/lib/buchung/trainerbereich'
import { hasAdminAccess } from '@/lib/roles'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Trainerbereich',
  robots: { index: false, follow: false },
}

/**
 * Das Layout läuft beim Wechsel zwischen Seiten nicht erneut. Jede Seite
 * darunter prüft den Zugang deshalb selbst noch einmal.
 */
export default async function TrainerLayout({ children }: { children: React.ReactNode }) {
  if (!buchungAktiv()) notFound()
  const zugang = await seitenZugang()
  return (
    <AdminDocument>
      <TrainerShell name={zugang.name} insPanel={hasAdminAccess(zugang.rolle)}>
        {children}
      </TrainerShell>
    </AdminDocument>
  )
}
