import Stripe from 'stripe'
import { BuchungsFehler } from './fehler'
import { stripeBereit } from './schalter'

let client: Stripe | null = null

/** Stripe-Zugang des Trägervereins. Wirft, solange die Schlüssel fehlen. */
export function stripeClient(): Stripe {
  if (!stripeBereit()) throw new BuchungsFehler('ZAHLUNG_NICHT_BEREIT')
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY!.trim(), {
    maxNetworkRetries: 2,
    timeout: 20_000,
  })
  return client
}
