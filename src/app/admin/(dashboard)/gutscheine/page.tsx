import { redirect } from 'next/navigation'
import { getUserRole } from '@/lib/roles.server'
import { ROLES, roleHierarchy } from '@/lib/roles'
import { PageHeader } from '@/components/admin/PageHeader'
import { gutscheineAktiv } from '@/lib/gutscheine/konto'
import { kasseBrauchtCodes } from '@/lib/willkommensgutschein'
import GutscheineListe from './GutscheineListe'
import NewsletterGutschein from './NewsletterGutschein'

/**
 * Gutschein-Bestellungen im Admin.
 *
 * Das Gate der Route-Group lässt auch Viewer durch. Die Liste enthält Namen
 * und Mailadressen der Käufer:innen, deshalb beginnt sie hier bei Editor.
 * Die Daten selbst schützt requireApiRole unter /api/admin/gutscheine.
 *
 * Solange der Verkauf aus ist, fragt die Seite nichts ab: Der Code kann vor
 * der Migration auf Produktion liegen, und dann gäbe es die Tabelle noch nicht.
 */

export const dynamic = 'force-dynamic'

export default async function GutscheinePage() {
  const role = await getUserRole()
  if (roleHierarchy[role] < roleHierarchy[ROLES.EDITOR]) {
    redirect('/admin')
  }

  const newsletter = (await kasseBrauchtCodes()) && <NewsletterGutschein />

  if (!gutscheineAktiv()) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Gutscheine"
          description="Der Gutscheinverkauf ist noch nicht eingeschaltet."
        />
        <p className="max-w-2xl text-sm leading-relaxed text-white/60">
          Zum Einschalten zuerst die Migration für die Tabelle der Bestellungen einspielen, dann
          auf Vercel GUTSCHEINE_AKTIV auf true setzen. Danach erscheinen hier die Bestellungen und
          die Seite /gutscheine ist öffentlich erreichbar.
        </p>
        {newsletter}
      </div>
    )
  }

  return (
    <GutscheineListe darfBestaetigen={role === ROLES.SUPER_ADMIN}>{newsletter}</GutscheineListe>
  )
}
