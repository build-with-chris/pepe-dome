/**
 * Termine einer Woche, darunter die Angebote je Kurs und die Trainer:innen.
 *
 * Lesen dürfen alle mit Zugang zum Admin, hier stehen keine Kundendaten. Die
 * Änderungen prüft jede Route unter /api/admin/buchung noch einmal selbst.
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/admin/PageHeader'
import { Abschnitt, BEREICH, Kasten, Leer, Marke, verweis } from '@/components/admin/buchung/anzeige'
import {
  AngebotAendern,
  SonderterminAnlegen,
  TerminAbsagen,
  TerminAendern,
  TrainerBearbeiten,
} from '@/components/admin/buchung/TerminDialoge'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { ladeAngebote, ladeTrainer, ladeWoche, tagSchema } from '@/lib/buchung/verwaltung'
import { berlinTag, berlinUhrzeit, berlinZuUtc, datumText, plusTage, terminText, wochentag } from '@/lib/buchung/zeit'
import { canRoleEdit, isRoleSuperAdmin } from '@/lib/roles'
import { getUserRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

const mittags = (tag: string) => berlinZuUtc(tag, '12:00')

export default async function TerminePage({ searchParams }: { searchParams: Promise<{ woche?: string }> }) {
  if (!buchungAktiv()) notFound()
  const role = await getUserRole()
  const darfAendern = canRoleEdit(role)
  const istSuper = isRoleSuperAdmin(role)

  const jetzt = new Date()
  const wunsch = tagSchema.safeParse((await searchParams).woche)
  const tag = wunsch.success ? wunsch.data : berlinTag(jetzt)
  const montag = plusTage(tag, 1 - wochentag(tag))
  const [termine, kurse, trainer] = await Promise.all([ladeWoche(montag, jetzt), ladeAngebote(), ladeTrainer()])
  const trainerWahl = trainer.map(({ id, name, active }) => ({ id, name, active }))
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(montag, i))

  return (
    <div className="space-y-10">
      <PageHeader
        title="Termine"
        description={`Woche vom ${datumText(mittags(montag))} bis ${datumText(mittags(plusTage(montag, 6)))}`}
        action={
          darfAendern && (
            <SonderterminAnlegen
              kurse={kurse.filter((k) => k.offer?.bookable).map(({ id, title }) => ({ id, title }))}
              trainer={trainerWahl}
            />
          )
        }
      />

      <nav aria-label="Woche wählen" className="flex flex-wrap gap-x-6">
        <Link className={verweis} href={`/admin/termine?woche=${plusTage(montag, -7)}`}>
          Vorige Woche
        </Link>
        <Link className={verweis} href="/admin/termine">
          Diese Woche
        </Link>
        <Link className={verweis} href={`/admin/termine?woche=${plusTage(montag, 7)}`}>
          Nächste Woche
        </Link>
      </nav>

      {termine.length === 0 && <Leer>In dieser Woche gibt es keine Termine.</Leer>}
      {tage.map((t) => {
        const amTag = termine.filter((x) => berlinTag(x.startsAt) === t)
        if (amTag.length === 0) return null
        return (
          <section key={t} className="space-y-3">
            <h2 className="text-lg font-semibold text-white">{datumText(mittags(t), 'de', true)}</h2>
            <ul className="space-y-3">
              {amTag.map((x) => {
                const abgesagt = x.status === 'ABGESAGT'
                return (
                  <li key={x.id}>
                    <Kasten className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1 text-sm text-white/70">
                        <p className="text-base font-medium text-white">
                          {berlinUhrzeit(x.startsAt)} bis {berlinUhrzeit(x.endsAt)} Uhr, {x.course.title}
                        </p>
                        <p>{x.trainer?.name ?? x.course.trainer}</p>
                        <p>
                          {x.belegt} von {x.capacity} Plätzen belegt, Warteliste: {x.wartend}
                        </p>
                        {x.note && <p>Hinweis: {x.note}</p>}
                        <p className="flex flex-wrap gap-2 pt-1">
                          {abgesagt ? (
                            <Marke art="achtung">Abgesagt</Marke>
                          ) : x.endsAt <= jetzt ? (
                            <Marke>Vorbei</Marke>
                          ) : x.belegt >= x.capacity ? (
                            <Marke art="achtung">Ausgebucht</Marke>
                          ) : (
                            <Marke art="gut">Geplant</Marke>
                          )}
                          {x.manual && !abgesagt && <Marke>Von Hand geändert</Marke>}
                          {x.startsAt.getTime() !== x.plannedStart.getTime() && (
                            <Marke>Verlegt, geplant war {terminText(x.plannedStart)}</Marke>
                          )}
                        </p>
                      </div>
                      {darfAendern && (
                        <div className="flex flex-wrap items-center gap-3">
                          <Link className={verweis} href={`/trainer/${x.id}`}>
                            Teilnehmerliste
                          </Link>
                          {!abgesagt && x.endsAt > jetzt && (
                            <>
                              <TerminAendern
                                id={x.id}
                                trainer={trainerWahl}
                                werte={{
                                  tag: berlinTag(x.startsAt),
                                  von: berlinUhrzeit(x.startsAt),
                                  bis: berlinUhrzeit(x.endsAt),
                                  capacity: x.capacity,
                                  trainerId: x.trainerId,
                                  note: x.note,
                                }}
                              />
                              <TerminAbsagen
                                id={x.id}
                                name={`${x.course.title}, ${terminText(x.startsAt)}`}
                                belegt={x.belegt}
                              />
                            </>
                          )}
                        </div>
                      )}
                    </Kasten>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      <Abschnitt
        titel="Angebote"
        text="Hier legst du fest, welche Kurse buchbar sind. Titel, Texte und Wochenzeiten pflegst du unter Kurse."
      >
        <ul className="space-y-3">
          {kurse.map((k) => (
            <li key={k.id}>
              <Kasten className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-sm text-white/70">
                  <p className="text-base font-medium text-white">{k.title}</p>
                  {k.bookingUrl ? (
                    <p>Wird über einen eigenen Link gebucht, nicht hier.</p>
                  ) : k.offer ? (
                    <p>
                      {BEREICH[k.offer.area]}, {k.offer.capacity} Plätze, Wochenzeiten: {k._count.slots}
                      {k.offer.forChildren && ', für Kinder'}
                      {k.offer.urbanSports && ', Urban Sports Club'}
                      {k.offer.wellpass && ', Wellpass'}
                    </p>
                  ) : (
                    <p>Noch nicht eingestellt.</p>
                  )}
                  <p className="flex flex-wrap gap-2 pt-1">
                    {k.offer?.bookable ? <Marke art="gut">Buchbar</Marke> : <Marke>Nicht buchbar</Marke>}
                    {k.status !== 'PUBLISHED' && <Marke art="achtung">Kurs ist nicht auf der Website</Marke>}
                  </p>
                </div>
                {darfAendern && !k.bookingUrl && (
                  <AngebotAendern
                    id={k.id}
                    titel={k.title}
                    trainer={trainerWahl}
                    werte={
                      k.offer ?? {
                        bookable: false,
                        area: k.target === 'kinder' ? 'KINDER' : null,
                        capacity: null,
                        forChildren: k.target === 'kinder',
                        urbanSports: false,
                        wellpass: false,
                        trainerId: null,
                      }
                    }
                  />
                )}
              </Kasten>
            </li>
          ))}
        </ul>
      </Abschnitt>

      <Abschnitt
        titel="Trainer:innen"
        text="So kommt die Person an ihre Kurslisten: Sie meldet sich unter /admin/sign-in mit genau der Mailadresse an, die hier steht. Danach gibst du ihr unter Freigaben die Rolle „Trainer:in“."
        aktion={istSuper && <TrainerBearbeiten />}
      >
        {istSuper && (
          <Link className={verweis} href="/admin/freigabe">
            Zu den Freigaben
          </Link>
        )}
        {trainer.length === 0 && <Leer>Noch niemand eingetragen.</Leer>}
        <ul className="space-y-3">
          {trainer.map((t) => (
            <li key={t.id}>
              <Kasten className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-white/70">
                  <p className="text-base font-medium text-white">{t.name}</p>
                  {istSuper && <p className="break-all">{t.email}</p>}
                  <p className="pt-1">{t.active ? <Marke art="gut">Aktiv</Marke> : <Marke>Nicht aktiv</Marke>}</p>
                </div>
                {istSuper && (
                  <TrainerBearbeiten trainer={{ id: t.id, name: t.name, email: t.email, active: t.active }} />
                )}
              </Kasten>
            </li>
          ))}
        </ul>
      </Abschnitt>
    </div>
  )
}
