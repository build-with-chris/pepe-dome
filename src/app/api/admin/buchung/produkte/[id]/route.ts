import { lies, route } from '@/lib/buchung/route'
import { produktSchema, speichereProdukt } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'
import { revalidateTraining } from '@/lib/revalidate-training'

export const PATCH = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const produkt = await speichereProdukt(params.id, await lies(request, produktSchema), `team:${wache.userId}`)
  await revalidateTraining()
  return produkt
})
