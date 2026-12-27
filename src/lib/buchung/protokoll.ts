import type { Prisma } from '@prisma/client'
import type { Db } from './db'

/**
 * Hält fest, wer was geändert hat. `actor` ist eine Clerk-Id, „kunde:<Id>“
 * oder „system“. Keine Namen und Mailadressen in `details`: Einträge lassen
 * sich nicht mehr löschen.
 */
export async function protokolliere(
  d: Db,
  eintrag: {
    actor: string
    action: string
    entity: string
    entityId: string
    details?: Prisma.InputJsonObject
  }
): Promise<void> {
  await d.auditEntry.create({ data: eintrag })
}
