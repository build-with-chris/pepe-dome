/** Preise und Produkte. Ansehen dürfen alle im Admin, ändern nur Super Admins. */

import type { ProductType } from '@prisma/client'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/admin/PageHeader'
import { Abschnitt, BEREICH, Kasten, Leer, Marke } from '@/components/admin/buchung/anzeige'
import { ProduktDialog } from '@/components/admin/buchung/ProduktDialog'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { ladeProdukte } from '@/lib/buchung/verwaltung'
import { euro } from '@/lib/gutscheine/pakete'
import { isRoleSuperAdmin } from '@/lib/roles'
import { getUserRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

const GRUPPEN: { type: ProductType; titel: string; text: string }[] = [
  { type: 'SCHNUPPER', titel: 'Schnupperstunden', text: 'Gibt es je Person nur für die allererste Buchung.' },
  { type: 'EINZEL', titel: 'Einzelstunden', text: 'Preis für einen einzelnen Termin.' },
  { type: 'KARTE', titel: 'Karten', text: 'Mehrere Einheiten auf einmal. Entwertet wird erst, wenn jemand da war.' },
  { type: 'ABO', titel: 'Abos', text: 'Monatlicher Beitrag. Ein Abo für Kinder braucht den Bereich Kinder.' },
]

type Produkt = Awaited<ReturnType<typeof ladeProdukte>>[number]

function eckdaten(p: Produkt): string {
  const teile = [p.area ? BEREICH[p.area] : 'Alle eigenen Kurse']
  if (p.type === 'KARTE') {
    teile.push(`${p.units} Einheiten`)
    teile.push(p.validityMonths ? `${p.validityMonths} Monate gültig` : 'gültig drei Jahre ab Jahresende')
  }
  if (p.type === 'ABO') {
    teile.push(p.bookingsPerMonth ? `${p.bookingsPerMonth} Buchungen im Monat` : 'unbegrenzt viele Buchungen')
    teile.push(p.minMonths ? `Mindestlaufzeit ${p.minMonths} Monate` : 'monatlich kündbar')
  }
  return teile.join(', ')
}

export default async function ProduktePage() {
  if (!buchungAktiv()) notFound()
  const darfAendern = isRoleSuperAdmin(await getUserRole())
  const produkte = await ladeProdukte()

  return (
    <div className="space-y-10">
      <PageHeader
        title="Produkte"
        description="Preisänderungen gelten nur für neue Käufe. Verkaufte Karten und laufende Abos behalten ihren Preis."
      />
      {GRUPPEN.map(({ type, titel, text }) => {
        const gruppe = produkte.filter((p) => p.type === type)
        return (
          <Abschnitt key={type} titel={titel} text={text} aktion={darfAendern && <ProduktDialog type={type} />}>
            {gruppe.length === 0 && <Leer>Noch nichts angelegt.</Leer>}
            <ul className="space-y-3">
              {gruppe.map((p) => (
                <li key={p.id}>
                  <Kasten className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-sm text-white/70">
                      <p className="text-base font-medium text-white">
                        {p.name}, {euro(p.priceCent)}
                        {p.type === 'ABO' && ' im Monat'}
                      </p>
                      <p>{eckdaten(p)}</p>
                      {p.description && <p>{p.description}</p>}
                      <p className="pt-1">
                        {p.active ? <Marke art="gut">Im Verkauf</Marke> : <Marke>Nicht im Verkauf</Marke>}
                      </p>
                    </div>
                    {darfAendern && <ProduktDialog type={type} produkt={p} />}
                  </Kasten>
                </li>
              ))}
            </ul>
          </Abschnitt>
        )
      })}
    </div>
  )
}
