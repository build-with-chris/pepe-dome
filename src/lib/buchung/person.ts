import type { Customer, Participant } from '@prisma/client'
import type { Tx } from './db'
import { BuchungsFehler } from './fehler'
import type { TerminMitKurs } from './plaetze'

/**
 * Wer nimmt teil? Bei Kinderkursen muss ein Kind des eigenen Kontos gewählt
 * sein, bei allen anderen darf keins gewählt sein.
 */
export async function pruefePerson(
  tx: Tx,
  termin: Pick<TerminMitKurs, 'course'>,
  customerId: string,
  participantId: string | null
): Promise<{ customer: Customer; participant: Participant | null }> {
  const customer = await tx.customer.findUnique({ where: { id: customerId } })
  if (!customer || customer.anonymizedAt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (!termin.course.offer?.forChildren) {
    if (participantId) throw new BuchungsFehler('EINGABE')
    return { customer, participant: null }
  }
  if (!participantId) throw new BuchungsFehler('KIND_FEHLT')
  const participant = await tx.participant.findFirst({ where: { id: participantId, customerId } })
  if (!participant) throw new BuchungsFehler('KIND_FEHLT')
  return { customer, participant }
}
