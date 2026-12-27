import { z } from 'zod'
import { kuendigeAbo, pausiereAbo } from '@/lib/buchung/abo'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ aktion: z.enum(['kuendigen', 'pausieren', 'fortsetzen']) })

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const { aktion } = await lies(request, schema)
  const o = { membershipId: params.id, actor: `team:${wache.userId}` }
  const endet = aktion === 'kuendigen' ? await kuendigeAbo(o) : null
  if (aktion !== 'kuendigen') await pausiereAbo({ ...o, pausieren: aktion === 'pausieren' })
  verschickeGleich()
  return { endet }
})
