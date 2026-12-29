import 'server-only'

/**
 * Wer im Admin als aktive Trainerin oder aktiver Trainer steht, bekommt die
 * Rolle beim ersten Anmelden von selbst. Trainer:innen eintragen darf nur ein
 * Super Admin, das ist die Freigabe.
 *
 * Es zählt nur eine Adresse, die Clerk bestätigt hat. Sonst könnte sich jemand
 * mit einer fremden Adresse anmelden. Vergeben wird nie mehr als „trainer“,
 * und eine vorhandene Rolle bleibt, wie sie ist.
 */

import { clerkClient, currentUser } from '@clerk/nextjs/server'
import { isAssignableRole, ROLES } from '@/lib/roles'
import { db } from './db'
import { protokolliere } from './protokoll'
import { buchungAktiv } from './schalter'

export async function gibTrainerRolle(): Promise<boolean> {
  if (!buchungAktiv()) return false
  const user = await currentUser()
  if (!user || isAssignableRole(user.publicMetadata?.role)) return false

  const adresse = user.emailAddresses.find((a) => a.id === user.primaryEmailAddressId)
  if (adresse?.verification?.status !== 'verified') return false
  const email = adresse.emailAddress.trim().toLowerCase()
  const trainer = await db.trainer.findFirst({ where: { email, active: true }, select: { id: true } })
  if (!trainer) return false

  const clerk = await clerkClient()
  await clerk.users.updateUserMetadata(user.id, { publicMetadata: { role: ROLES.TRAINER } })
  await protokolliere(db, {
    actor: 'system',
    action: 'trainer.freigeschaltet',
    entity: 'trainer',
    entityId: trainer.id,
    details: { login: user.id },
  })
  return true
}
