import { lies, route } from '@/lib/buchung/route'
import { produktSchema, speichereProdukt } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'
import { revalidateTraining } from '@/lib/revalidate-training'

export const POST = route(async (request) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const produkt = await speichereProdukt(null, await lies(request, produktSchema), `team:${wache.userId}`)
  await revalidateTraining()
  return produkt
})
