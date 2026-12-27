/** Alles zu einer Person: Daten, Buchungen, Karten, Abos, Zahlungen. Ab Editor. */

import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { PageHeader } from '@/components/admin/PageHeader'
import {
  Abschnitt,
  ABOSTATUS,
  ANWESENHEIT,
  BEREICH,
  BUCHUNGSSTATUS,
  JOURNAL,
  KAUFSTATUS,
  Kasten,
  Leer,
  Marke,
  TARIF,
  verweis,
  wer,
  ZAHLART,
  ZAHLUNG,
} from '@/components/admin/buchung/anzeige'
import {
  AboAktion,
  BuchungStornieren,
  Erstatten,
  FuerPersonBuchen,
  GuthabenKorrigieren,
  KarteAusstellen,
  KindAnlegen,
  KontoLoeschen,
  NotizAendern,
  PersonAendern,
} from '@/components/admin/buchung/KundenDialoge'
import { kindMoeglich } from '@/lib/buchung/person'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { ladeBuchbareTermine, ladeKunde, ladeProdukte } from '@/lib/buchung/verwaltung'
import { datumText, terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { canRoleEdit, isRoleSuperAdmin } from '@/lib/roles'
import { getUserRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

const vorzeichen = (n: number) => (n > 0 ? `+${n}` : String(n))

export default async function KundePage({ params }: { params: Promise<{ id: string }> }) {
  if (!buchungAktiv()) notFound()
  const role = await getUserRole()
  if (!canRoleEdit(role)) redirect('/admin')
  const istSuper = isRoleSuperAdmin(role)

  const jetzt = new Date()
  const kunde = await ladeKunde((await params).id)
  if (!kunde) notFound()
  const geloescht = kunde.anonymizedAt !== null
  const [termine, produkte] = geloescht ? [[], []] : await Promise.all([ladeBuchbareTermine(jetzt), ladeProdukte()])
  const kartenProdukte = produkte
    .filter((p) => p.type === 'KARTE')
    .map(({ id, name, priceCent, units, active }) => ({ id, name, priceCent, units, active }))

  return (
    <div className="space-y-10">
      <Link className={verweis} href="/admin/kunden">
        Alle Personen
      </Link>
      <PageHeader
        title={kunde.name}
        description={geloescht ? `Gelöscht am ${datumText(kunde.anonymizedAt!)}` : kunde.email}
      />

      {!geloescht && (
        <Abschnitt titel="Daten">
          <Kasten className="space-y-4 text-sm text-white/70">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-white/50">Mail</dt>
                <dd className="break-all text-white">{kunde.email}</dd>
              </div>
              <div>
                <dt className="text-white/50">Telefon</dt>
                <dd className="text-white">{kunde.phone ?? 'Nicht angegeben'}</dd>
              </div>
              <div>
                <dt className="text-white/50">Notfallnummer</dt>
                <dd className="text-white">{kunde.emergencyPhone ?? 'Nicht angegeben'}</dd>
              </div>
              <div>
                <dt className="text-white/50">Kinder</dt>
                <dd className="text-white">
                  {kunde.participants.map((k) => `${k.firstName} (${k.birthYear})`).join(', ') || 'Keine'}
                </dd>
              </div>
              <div>
                <dt className="text-white/50">Angelegt</dt>
                <dd className="text-white">{datumText(kunde.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-white/50">Login</dt>
                <dd className="text-white">{kunde.authUserId ? 'War schon angemeldet' : 'Noch nie angemeldet'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-white/50">Interne Notiz</dt>
                <dd className="whitespace-pre-wrap text-white">{kunde.internalNote ?? 'Keine'}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-3">
              <PersonAendern person={{ id: kunde.id, name: kunde.name, email: kunde.email, phone: kunde.phone }} />
              <KindAnlegen customerId={kunde.id} notfall={kunde.emergencyPhone} />
              <NotizAendern id={kunde.id} notiz={kunde.internalNote} />
            </div>
          </Kasten>
        </Abschnitt>
      )}

      <Abschnitt
        titel="Buchungen"
        aktion={
          !geloescht && (
            <FuerPersonBuchen
              customerId={kunde.id}
              kinder={kunde.participants.map(({ id, firstName }) => ({ id, firstName }))}
              termine={termine.map((t) => ({
                id: t.id,
                text: `${terminText(t.startsAt)}, ${t.course.title}`,
                fuerKinder: t.course.offer?.forChildren ?? false,
                auchKinder: t.course.offer ? kindMoeglich(t.course.offer) : false,
              }))}
            />
          )
        }
      >
        {kunde.bookings.length === 0 && <Leer>Noch keine Buchungen.</Leer>}
        <ul className="space-y-3">
          {kunde.bookings.map((b) => {
            const aktiv = b.status === 'BESTAETIGT' || b.status === 'RESERVIERT'
            const titel = `${b.session.course.title}, ${terminText(b.session.startsAt)}`
            return (
              <li key={b.id}>
                <Kasten className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 text-sm text-white/70">
                    <p className="text-base font-medium text-white">{titel}</p>
                    <p>
                      {b.participant && `Für ${b.participant.firstName}. `}
                      {TARIF[b.tariff]}
                      {b.priceCent !== null && `, ${euro(b.priceCent)}`}
                      {ZAHLUNG[b.paymentStatus] && `, ${ZAHLUNG[b.paymentStatus]}`}
                    </p>
                    <p className="flex flex-wrap gap-2 pt-1">
                      <Marke art={b.status === 'BESTAETIGT' ? 'gut' : 'neutral'}>{BUCHUNGSSTATUS[b.status]}</Marke>
                      {b.status === 'STORNIERT' && b.lateCancel && <Marke>Nach der Frist</Marke>}
                      {b.status === 'BESTAETIGT' && b.session.startsAt <= jetzt && (
                        <Marke art={b.attendance === 'ANWESEND' ? 'gut' : 'achtung'}>{ANWESENHEIT[b.attendance]}</Marke>
                      )}
                    </p>
                  </div>
                  {aktiv && b.attendance === 'OFFEN' && (
                    <BuchungStornieren
                      id={b.id}
                      name={titel}
                      fristVorbei={jetzt > b.kostenlosBis}
                      onlineBezahlt={b.tariff === 'ONLINE' && b.paymentStatus === 'BEZAHLT'}
                      darfErstatten={istSuper}
                    />
                  )}
                </Kasten>
              </li>
            )
          })}
        </ul>
      </Abschnitt>

      <Abschnitt
        titel="Karten"
        aktion={
          !geloescht &&
          kartenProdukte.length > 0 && <KarteAusstellen customerId={kunde.id} produkte={kartenProdukte} />
        }
      >
        {!geloescht && kartenProdukte.length === 0 && (
          <Leer>Zum Ausstellen muss unter Produkte erst eine Karte angelegt sein.</Leer>
        )}
        {kunde.passes.length === 0 && <Leer>Keine Karten.</Leer>}
        <ul className="space-y-3">
          {kunde.passes.map((k) => (
            <li key={k.id}>
              <Kasten className="space-y-3 text-sm text-white/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-base font-medium text-white">{k.name}</p>
                    <p>
                      {k.stand.guthaben} übrig, {k.stand.zurueckgelegt} zurückgelegt, {k.stand.frei} frei
                    </p>
                    <p>
                      {k.area ? BEREICH[k.area] : 'Alle eigenen Kurse'}, gültig bis {datumText(k.validUntil)}
                      {!k.purchaseId && ', ohne Zahlung übernommen'}
                    </p>
                    {k.validUntil <= jetzt && <Marke art="achtung">Abgelaufen</Marke>}
                  </div>
                  {istSuper && !geloescht && <GuthabenKorrigieren passId={k.id} />}
                </div>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-white/80 focus-visible:outline-2 focus-visible:outline-[#016dca]">
                    Verlauf anzeigen ({k.entries.length})
                  </summary>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[36rem] text-left">
                      <thead className="text-white/50">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Wann</th>
                          <th className="py-2 pr-4 font-medium">Was</th>
                          <th className="py-2 pr-4 font-medium">Guthaben</th>
                          <th className="py-2 pr-4 font-medium">Zurückgelegt</th>
                          <th className="py-2 pr-4 font-medium">Wer</th>
                          <th className="py-2 font-medium">Grund</th>
                        </tr>
                      </thead>
                      <tbody>
                        {k.entries.map((e) => (
                          <tr key={e.id} className="border-t border-white/[0.06]">
                            <td className="py-2 pr-4">{terminText(e.createdAt)}</td>
                            <td className="py-2 pr-4">{JOURNAL[e.type]}</td>
                            <td className="py-2 pr-4">{vorzeichen(e.units)}</td>
                            <td className="py-2 pr-4">{vorzeichen(e.reserved)}</td>
                            <td className="py-2 pr-4">{wer(e.actor)}</td>
                            <td className="py-2">{e.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </Kasten>
            </li>
          ))}
        </ul>
      </Abschnitt>

      <Abschnitt titel="Abos" text="Abos schließt die Person selbst auf der Website ab.">
        {kunde.memberships.length === 0 && <Leer>Keine Abos.</Leer>}
        <ul className="space-y-3">
          {kunde.memberships.map((a) => (
            <li key={a.id}>
              <Kasten className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-sm text-white/70">
                  <p className="text-base font-medium text-white">
                    {a.name}, {euro(a.priceCent)} im Monat
                  </p>
                  <p>
                    {a.participant && `Für ${a.participant.firstName}. `}
                    {a.area ? BEREICH[a.area] : 'Alle eigenen Kurse'}, seit {datumText(a.startedAt)}
                    {a.paidUntil && `, bezahlt bis ${datumText(a.paidUntil)}`}
                    {a.minTermEnd && a.minTermEnd > jetzt && `, Mindestlaufzeit bis ${datumText(a.minTermEnd)}`}
                  </p>
                  <p className="flex flex-wrap gap-2 pt-1">
                    <Marke art={a.status === 'AKTIV' ? 'gut' : a.status === 'BEENDET' ? 'neutral' : 'achtung'}>
                      {ABOSTATUS[a.status]}
                    </Marke>
                    {a.cancelAt && a.status !== 'BEENDET' && (
                      <Marke art="achtung">Gekündigt zum {datumText(a.cancelAt)}</Marke>
                    )}
                  </p>
                </div>
                {a.stripeSubscriptionId && a.status !== 'BEENDET' && (
                  <div className="flex flex-wrap gap-3">
                    {a.status === 'PAUSIERT' ? (
                      <AboAktion id={a.id} aktion="fortsetzen" />
                    ) : (
                      <AboAktion id={a.id} aktion="pausieren" />
                    )}
                    {!a.cancelAt && <AboAktion id={a.id} aktion="kuendigen" />}
                  </div>
                )}
              </Kasten>
            </li>
          ))}
        </ul>
      </Abschnitt>

      <Abschnitt titel="Zahlungen" text="Was vor Ort für einzelne Termine bezahlt wurde, steht bei den Buchungen.">
        {kunde.purchases.length === 0 && <Leer>Keine Zahlungen.</Leer>}
        <ul className="space-y-3">
          {kunde.purchases.map((z) => {
            const offenCent = z.amountCent - z.refundedCent
            const erstattbar = (z.status === 'BEZAHLT' || z.status === 'TEILERSTATTET') && offenCent > 0
            const nurBeiStripe = z.method === 'STRIPE' && !z.stripePaymentIntentId
            return (
              <li key={z.id}>
                <Kasten className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 text-sm text-white/70">
                    <p className="text-base font-medium text-white">
                      {z.productName}, {euro(z.amountCent)}
                    </p>
                    <p>
                      {ZAHLART[z.method]}, {datumText(z.paidAt ?? z.createdAt)}
                      {z.refundedCent > 0 && `, davon ${euro(z.refundedCent)} erstattet`}
                    </p>
                    <p className="pt-1">
                      <Marke art={z.status === 'BEZAHLT' ? 'gut' : 'neutral'}>{KAUFSTATUS[z.status]}</Marke>
                    </p>
                  </div>
                  {istSuper && erstattbar && nurBeiStripe && (
                    <p className="max-w-60 text-sm text-white/60">Beiträge aus einem Abo erstattest du direkt bei Stripe.</p>
                  )}
                  {istSuper && erstattbar && !nurBeiStripe && (
                    <Erstatten
                      id={z.id}
                      name={z.productName}
                      offenCent={offenCent}
                      bisherCent={z.refundedCent}
                      online={z.method === 'STRIPE'}
                      freieEinheiten={z.freieEinheiten}
                    />
                  )}
                </Kasten>
              </li>
            )
          })}
        </ul>
      </Abschnitt>

      {istSuper && !geloescht && (
        <Abschnitt
          titel="Datenschutz"
          text="Die Auskunft enthält alles, was wir zur Person gespeichert haben, auch die interne Notiz. Löschen geht erst, wenn kein Abo läuft, kein Termin gebucht und kein Guthaben mehr offen ist."
        >
          <div className="flex flex-wrap items-center gap-6">
            <a className={verweis} href={`/api/admin/buchung/kunden/${kunde.id}/export`} download>
              Auskunft herunterladen
            </a>
            <KontoLoeschen id={kunde.id} />
          </div>
        </Abschnitt>
      )}
    </div>
  )
}
