import { notFound } from 'next/navigation'
import TerminKarte from '@/components/trainer/TerminKarte'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { ladeTerminliste, seitenZugang, type ListenTermin } from '@/lib/buchung/trainerbereich'

export const dynamic = 'force-dynamic'

export default async function TrainerSeite() {
  if (!buchungAktiv()) notFound()
  const zugang = await seitenZugang()
  const { heute, kommende, vergangene } = await ladeTerminliste(zugang)

  const abschnitt = (titel: string, termine: ListenTermin[], leer: string, mitDatum = true) => (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-white">{titel}</h2>
      {termine.length === 0 ? (
        <p className="mt-2 text-base text-white/60">{leer}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {termine.map((t) => (
            <li key={t.id}>
              <TerminKarte termin={t} mitDatum={mitDatum} mitTrainer={zugang.alle} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <>
      <h1 className="text-2xl font-semibold text-white">{zugang.alle ? 'Alle Kurse' : 'Deine Kurse'}</h1>
      {!zugang.alle && !zugang.trainerId && (
        <p role="alert" className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 p-4 text-base text-amber-100">
          Deine Mailadresse ist noch keinem Trainerprofil zugeordnet. Bitte sag dem Team Bescheid.
        </p>
      )}
      {abschnitt('Heute', heute, 'Heute steht kein Kurs an.', false)}
      {zugang.alle
        ? abschnitt('Nächste 14 Tage', kommende, 'In den nächsten 14 Tagen steht kein Kurs an.')
        : abschnitt('Nächste 8 Wochen', kommende, 'In den nächsten 8 Wochen steht kein Kurs an.')}
      {abschnitt('Letzte 14 Tage', vergangene, 'In den letzten 14 Tagen gab es keinen Kurs.')}
    </>
  )
}
