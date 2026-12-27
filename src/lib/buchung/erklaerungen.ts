/**
 * Kündigung und Widerruf über das öffentliche Formular.
 *
 * Hier wird nur angenommen und bestätigt. Wirksam macht die Erklärung das Team
 * im Admin, denn ohne Anmeldung kann jede Person jeden Namen eintragen.
 */

import type { ContractRequestType } from '@prisma/client'
import { kuendigungsTermin } from './abo'
import { transaktion, type Tx } from './db'
import { basisUrl, baueMail, vertragsMail } from './mails'
import { teamAdresse } from './schalter'
import { stelleEin } from './warteschlange'
import { datumText } from './zeit'

export const ERKLAERUNG: Record<ContractRequestType, string> = {
  KUENDIGUNG: 'Kündigung',
  KUENDIGUNG_WICHTIGER_GRUND: 'Kündigung aus wichtigem Grund',
  WIDERRUF: 'Widerruf',
}

/** Laufende Abos zu dieser Adresse und wann sie bei einer Kündigung von heute enden. */
async function aboEnden(tx: Tx, customerId: string | undefined, jetzt: Date): Promise<{ abo: string; am: Date }[]> {
  if (!customerId) return []
  const abos = await tx.membership.findMany({
    where: { customerId, status: { in: ['AKTIV', 'ZAHLUNG_FEHLGESCHLAGEN', 'PAUSIERT'] } },
    orderBy: { createdAt: 'asc' },
  })
  return abos.map((a) => ({ abo: a.name, am: a.cancelAt ?? kuendigungsTermin(a, jetzt) }))
}

export function nimmErklaerungAn(e: {
  type: ContractRequestType
  name: string
  email: string
  contract: string
  reason?: string | null
  wantedDate?: string | null
}): Promise<Date> {
  return transaktion(async (tx) => {
    const kunde = await tx.customer.findUnique({ where: { email: e.email } })
    const zeile = await tx.contractRequest.create({
      data: {
        type: e.type,
        name: e.name,
        email: e.email,
        contract: e.contract,
        reason: e.reason || null,
        wantedDate: e.wantedDate || null,
        customerId: kunde?.id,
      },
    })
    const art = ERKLAERUNG[e.type]
    // Das Datum steht nur in der Mail an die hinterlegte Adresse, nie auf der Seite.
    const ordentlich = e.type === 'KUENDIGUNG'
    const enden = ordentlich ? await aboEnden(tx, kunde?.id, zeile.createdAt) : []
    const zum = {
      WIDERRUF: 'sofort',
      KUENDIGUNG_WICHTIGER_GRUND: e.wantedDate || 'sofort',
      KUENDIGUNG: e.wantedDate || (enden.length === 1 ? datumText(enden[0].am) : 'nächstmöglicher Zeitpunkt'),
    }[e.type]
    let hinweis: string | null = null
    if (ordentlich && enden.length === 0) {
      hinweis =
        'Zu dieser E-Mail-Adresse haben wir kein laufendes Abo gefunden. Wir suchen es heraus und schreiben dir, an welchem Datum es endet.'
    } else if (ordentlich && e.wantedDate) {
      hinweis = 'Das ist der früheste Zeitpunkt. Hast du ein späteres Datum gewünscht, gilt dein Wunsch.'
    }
    await stelleEin(tx, {
      key: `erklaerung:${zeile.id}`,
      kind: 'erklaerung',
      an: e.email,
      mail: vertragsMail({
        art,
        name: e.name,
        email: e.email,
        vertrag: e.contract,
        zum,
        enden,
        hinweis,
        grund: e.reason ?? '',
        eingang: zeile.createdAt,
      }),
    })
    await stelleEin(tx, {
      key: `erklaerung-team:${zeile.id}`,
      kind: 'team',
      an: teamAdresse(),
      mail: baueMail(`${art} eingegangen`, `${art} eingegangen`, [
        'Über die Website ist eine Erklärung eingegangen. Bitte im Admin prüfen und bearbeiten.',
        ...enden.map((x) => `Bestätigt haben wir: „${x.abo}“ endet am ${datumText(x.am)}. Bitte das Abo vorher im Admin kündigen.`),
        { link: `${basisUrl()}/admin/buchungen`, label: 'Im Admin öffnen' },
      ]),
    })
    return zeile.createdAt
  })
}
