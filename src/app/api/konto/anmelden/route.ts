import { anmeldeSchema } from '@/lib/buchung/eingaben'
import { meldeAn } from '@/lib/buchung/kunden-auth'
import { lies, route } from '@/lib/buchung/route'

/** POST: Code prüfen. `neu` heißt, es fehlt noch der Name (PATCH /api/konto). */
export const POST = route(async (request) => meldeAn(await lies(request, anmeldeSchema)))
