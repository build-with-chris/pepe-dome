/**
 * Nachricht aus dem Trainerbereich an Leute, die einen Termin gebucht haben.
 *
 * Trainer:innen bekommen die Mailadressen nie zu sehen. Verschickt wird über
 * die Warteschlange, Antworten gehen an das Team.
 */

import { z } from 'zod'
import { transaktion } from './db'
import { BuchungsFehler } from './fehler'
import { nachrichtMail } from './mails'
import { sperreTermin } from './plaetze'
import { protokolliere } from './protokoll'
import { pruefeTermin, schreibbarSeit, type Zugang } from './trainerbereich'
import { mailTermin } from './warteliste'
import { stelleEin } from './warteschlange'

export const nachrichtSchema = z.object({
  /** Kommt aus dem Browser und bleibt bei einem zweiten Versuch gleich. So geht nichts doppelt raus. */
  nachrichtId: z.uuid(),
  text: z.string().trim().min(1).max(2000),
  buchungen: z.array(z.string().min(1).max(64)).min(1).max(500),
})

export async function schreibeTeilnehmenden(
  zugang: Zugang,
  sessionId: string,
  { nachrichtId, text, buchungen }: z.infer<typeof nachrichtSchema>,
  jetzt = new Date()
): Promise<{ empfaenger: number }> {
  await pruefeTermin(zugang, sessionId)
  return transaktion(async (tx) => {
    const termin = await sperreTermin(tx, sessionId)
    if (termin.endsAt <= schreibbarSeit(jetzt)) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Dieser Kurs ist schon zu lange vorbei.')
    }
    const gebucht = await tx.booking.findMany({
      where: {
        id: { in: buchungen },
        sessionId,
        status: 'BESTAETIGT',
        customer: { is: { anonymizedAt: null } },
      },
      include: { customer: true, participant: true },
      orderBy: { createdAt: 'asc' },
    })
    // Wer mehrere Kinder angemeldet hat, bekommt eine Mail und nicht drei.
    const personen = new Map(gebucht.map((b) => [b.customerId, b.customer!]))
    if (personen.size === 0) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Von den Ausgewählten hat niemand eine Mailadresse bei uns.')
    }
    const schluessel = `nachricht:${sessionId}:${nachrichtId}`
    if (await tx.mailJob.count({ where: { key: { startsWith: `${schluessel}:` } } })) {
      return { empfaenger: personen.size }
    }
    for (const [customerId, person] of personen) {
      const kinder = gebucht.flatMap((b) =>
        b.customerId === customerId && b.participant ? [b.participant.firstName] : []
      )
      await stelleEin(tx, {
        key: `${schluessel}:${customerId}`,
        kind: 'nachricht',
        an: person.email,
        sessionId,
        mail: nachrichtMail({ ...person, kind: kinder.join(', ') || null }, mailTermin(termin), {
          von: zugang.name,
          text,
        }),
      })
    }
    await protokolliere(tx, {
      actor: zugang.actor,
      action: 'termin.nachricht',
      entity: 'session',
      entityId: sessionId,
      details: { empfaenger: personen.size },
    })
    return { empfaenger: personen.size }
  })
}
