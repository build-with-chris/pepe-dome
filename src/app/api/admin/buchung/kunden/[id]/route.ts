import { lies, route } from '@/lib/buchung/route'
import { aendereKunde, kundeAendernSchema, loescheKonto } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const PATCH = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  await aendereKunde(params.id, await lies(request, kundeAendernSchema), `team:${wache.userId}`)
})

export const DELETE = route(async (_request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  return loescheKonto(params.id, `team:${wache.userId}`)
})
