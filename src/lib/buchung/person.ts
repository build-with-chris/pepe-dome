import type { CourseOffer, Customer, Participant } from '@prisma/client'
import { transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import type { TerminMitKurs } from './plaetze'

/** Workshops sind für Groß und Klein: Man bucht für sich oder für ein Kind. */
export const kindMoeglich = (offer: Pick<CourseOffer, 'area' | 'forChildren'>): boolean =>
  offer.forChildren || offer.area === 'WORKSHOP'

/**
 * Wer nimmt teil? Bei Kinderkursen muss ein Kind des eigenen Kontos gewählt
 * sein, bei Workshops darf es, bei allen anderen darf keins gewählt sein.
 */
export async function pruefePerson(
  tx: Tx,
  termin: Pick<TerminMitKurs, 'course'>,
  customerId: string,
  participantId: string | null
): Promise<{ customer: Customer; participant: Participant | null }> {
  const customer = await tx.customer.findUnique({ where: { id: customerId } })
  if (!customer || customer.anonymizedAt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const { offer } = termin.course
  if (!participantId) {
    if (offer?.forChildren) throw new BuchungsFehler('KIND_FEHLT')
    return { customer, participant: null }
  }
  if (!offer || !kindMoeglich(offer)) throw new BuchungsFehler('EINGABE')
  const participant = await tx.participant.findFirst({ where: { id: participantId, customerId } })
  if (!participant) throw new BuchungsFehler('KIND_FEHLT')
  return { customer, participant }
}

const HOECHSTENS_KINDER = 8

/** Kind zu einem Konto anlegen, durch den Elternteil oder das Team. */
export function legeKindAn(
  customerId: string,
  { emergencyPhone, ...kind }: { firstName: string; birthYear: number; emergencyPhone: string }
): Promise<{ id: string }> {
  return transaktion(async (tx) => {
    // Das Update sperrt die Zeile, damit zählt die Grenze auch bei Doppelklicks.
    const { count } = await tx.customer.updateMany({
      where: { id: customerId, anonymizedAt: null },
      data: { emergencyPhone },
    })
    if (count === 0) throw new BuchungsFehler('NICHT_GEFUNDEN')
    if ((await tx.participant.count({ where: { customerId } })) >= HOECHSTENS_KINDER) {
      throw new BuchungsFehler('NICHT_MOEGLICH')
    }
    const { id } = await tx.participant.create({ data: { ...kind, customerId } })
    return { id }
  })
}
