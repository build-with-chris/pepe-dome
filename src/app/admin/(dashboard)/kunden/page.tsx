/** Personen suchen und anlegen. Kundendaten, deshalb erst ab Editor. */

import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/admin/PageHeader'
import { Kasten, Leer, verweis } from '@/components/admin/buchung/anzeige'
import { Feld } from '@/components/admin/buchung/formular'
import { PersonAnlegen } from '@/components/admin/buchung/KundenDialoge'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { sucheKunden } from '@/lib/buchung/verwaltung'
import { canRoleEdit } from '@/lib/roles'
import { getUserRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

export default async function KundenPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!buchungAktiv()) notFound()
  if (!canRoleEdit(await getUserRole())) redirect('/admin')

  const { q, seite: roh } = await searchParams
  const suche = typeof q === 'string' ? q.trim().slice(0, 100) : ''
  const seite = Math.min(Math.max(1, Math.floor(Number(roh)) || 1), 10_000)
  const { anzahl, personen, seiten } = await sucheKunden(suche, seite)
  const zurSeite = (n: number) => `/admin/kunden?${new URLSearchParams({ ...(suche && { q: suche }), seite: String(n) })}`

  return (
    <div className="space-y-6">
      <PageHeader title="Kunden" description="Alle, die ein Konto für die Kursbuchung haben." action={<PersonAnlegen />} />

      <form className="flex max-w-xl flex-wrap items-end gap-3" role="search">
        <div className="min-w-52 flex-1">
          <Feld key={suche} name="q" type="search" label="Name oder Mailadresse" maxLength={100} defaultValue={suche} />
        </div>
        <Button type="submit" className="min-h-11">
          Suchen
        </Button>
      </form>

      <p className="text-sm text-white/60">{anzahl === 1 ? '1 Person' : `${anzahl} Personen`}</p>
      {personen.length === 0 && <Leer>Niemand gefunden.</Leer>}
      <ul className="space-y-3">
        {personen.map((p) => (
          <li key={p.id}>
            <Link
              href={`/admin/kunden/${p.id}`}
              className="block rounded-xl focus-visible:outline-2 focus-visible:outline-[#016dca]"
            >
              <Kasten className="text-sm text-white/70 hover:bg-white/[0.05]">
                <span className="block text-base font-medium text-white">{p.name}</span>
                <span className="block break-all">{p.email}</span>
                {p.phone && <span className="block">{p.phone}</span>}
              </Kasten>
            </Link>
          </li>
        ))}
      </ul>

      {seiten > 1 && (
        <nav aria-label="Seiten" className="flex flex-wrap items-center gap-x-6">
          {seite > 1 && (
            <Link className={verweis} href={zurSeite(seite - 1)}>
              Zurück
            </Link>
          )}
          <span className="text-sm text-white/60">
            Seite {seite} von {seiten}
          </span>
          {seite < seiten && (
            <Link className={verweis} href={zurSeite(seite + 1)}>
              Weiter
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}
