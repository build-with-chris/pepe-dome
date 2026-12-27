/**
 * Kündigung und Widerruf über das öffentliche Formular.
 *
 * Hier wird nur angenommen und bestätigt. Wirksam macht die Erklärung das Team
 * im Admin, denn ohne Anmeldung kann jede Person jeden Namen eintragen.
 */

import type { ContractRequestType } from '@prisma/client'
import { transaktion } from './db'
import { basisUrl, baueMail, vertragsMail } from './mails'
import { teamAdresse } from './schalter'
import { stelleEin } from './warteschlange'

export const ERKLAERUNG: Record<ContractRequestType, string> = {
  KUENDIGUNG: 'Kündigung',
  KUENDIGUNG_WICHTIGER_GRUND: 'Kündigung aus wichtigem Grund',
  WIDERRUF: 'Widerruf',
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
    await stelleEin(tx, {
      key: `erklaerung:${zeile.id}`,
      kind: 'erklaerung',
      an: e.email,
      mail: vertragsMail({
        art,
        name: e.name,
        email: e.email,
        vertrag: e.contract,
        zum: e.type === 'WIDERRUF' ? 'sofort' : e.wantedDate || 'nächstmöglicher Zeitpunkt',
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
        { link: `${basisUrl()}/admin/buchungen`, label: 'Im Admin öffnen' },
      ]),
    })
    return zeile.createdAt
  })
}
