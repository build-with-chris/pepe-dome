import { notFound } from 'next/navigation'
import Teilnehmerliste from '@/components/trainer/Teilnehmerliste'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { ladeTerminDetail, seitenZugang } from '@/lib/buchung/trainerbereich'

export const dynamic = 'force-dynamic'

export default async function TerminSeite({ params }: { params: Promise<{ id: string }> }) {
  if (!buchungAktiv()) notFound()
  const zugang = await seitenZugang()
  const { id } = await params
  const termin = await ladeTerminDetail(zugang, id).catch((e) => {
    if (e instanceof BuchungsFehler && e.code === 'NICHT_GEFUNDEN') notFound()
    throw e
  })
  // Nach einer Absage oder Änderung lädt die Seite neu, dann zählt der neue Stand.
  return <Teilnehmerliste key={`${termin.id}:${termin.geladen}`} start={termin} />
}
