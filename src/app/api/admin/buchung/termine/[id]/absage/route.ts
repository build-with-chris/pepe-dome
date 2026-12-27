import { z } from 'zod'
import { erstatteFaellige } from '@/lib/buchung/erstattungen'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { sageAb } from '@/lib/buchung/stornieren'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ hinweis: z.string().trim().max(300).nullable() })

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const { hinweis } = await lies(request, schema)
  const ergebnis = await sageAb({ sessionId: params.id, hinweis, actor: `team:${wache.userId}` })
  verschickeGleich(erstatteFaellige)
  return ergebnis
})
