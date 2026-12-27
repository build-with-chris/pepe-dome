import { meldeAb } from '@/lib/buchung/kunden-auth'
import { route } from '@/lib/buchung/route'

export const POST = route(async () => meldeAb())
