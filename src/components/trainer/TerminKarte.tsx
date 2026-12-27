import Link from 'next/link'
import type { ListenTermin } from '@/lib/buchung/trainerbereich'
import { berlinUhrzeit, datumText } from '@/lib/buchung/zeit'

function anwesenheitText(t: ListenTermin): string {
  if (t.angemeldet === 0) return 'Niemand war angemeldet'
  if (t.offen === 0) return 'Anwesenheit eingetragen'
  return `Anwesenheit offen: ${t.offen} von ${t.angemeldet}`
}

export default function TerminKarte({
  termin: t,
  mitDatum,
  mitTrainer,
}: {
  termin: ListenTermin
  mitDatum: boolean
  mitTrainer: boolean
}) {
  const beginn = new Date(t.beginn)
  return (
    <Link
      href={`/trainer/${t.id}`}
      className="block rounded-xl border border-white/[0.12] bg-white/[0.03] p-4 transition-colors hover:border-white/30 hover:bg-white/[0.06]"
    >
      {mitDatum && <p className="text-sm text-white/70">{datumText(beginn, 'de', true)}</p>}
      <p className="text-2xl font-semibold text-white">
        {berlinUhrzeit(beginn)} bis {berlinUhrzeit(new Date(t.ende))}
      </p>
      <p className="mt-1 text-lg font-medium text-white">{t.kurs}</p>
      {mitTrainer && <p className="text-sm text-white/60">{t.trainer ?? 'Noch niemand zugeteilt'}</p>}
      {t.hinweis && <p className="mt-2 text-sm text-white/80">Hinweis: {t.hinweis}</p>}
      {t.abgesagt ? (
        <p className="mt-3 inline-block rounded-md border border-red-400/50 px-2.5 py-1 text-sm font-semibold text-red-200">
          Abgesagt
        </p>
      ) : (
        <>
          <p className="mt-3 text-base text-white/80">
            {t.angemeldet} von {t.plaetze} angemeldet
            {t.warteliste > 0 && `, ${t.warteliste} auf der Warteliste`}
          </p>
          {t.vorbei && (
            <p className={t.offen > 0 ? 'mt-1 text-sm font-semibold text-amber-200' : 'mt-1 text-sm text-white/60'}>
              {anwesenheitText(t)}
            </p>
          )}
        </>
      )}
    </Link>
  )
}
