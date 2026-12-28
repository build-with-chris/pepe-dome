/**
 * Ersatz für das npm-Paket `resend`, damit kein Test echte Mails verschickt.
 *
 * Nötig, weil der Prisma-Client beim Laden die `.env` einliest. Damit steht
 * auch im Testlauf der echte RESEND_API_KEY bereit, und ein Test, der
 * `sendNewsletter` aufruft, ginge wirklich an Resend.
 *
 * Einbinden:
 *   vi.mock('resend', () => import('../mail-attrappe'))
 *
 * `src/lib/resend.ts` läuft dabei echt mit, also auch die Links in den Mails.
 */

import { vi } from 'vitest'

// src/lib/resend.ts wirft beim Import ohne Schlüssel.
process.env.RESEND_API_KEY = 're_nur_fuer_tests'

type Mail = { to: string; subject: string; html: string; text: string }

export const einzelversand = vi.fn(async (_mail: Mail) => ({
  data: { id: 'mail-einzeln' },
  error: null,
}))

export const stapelversand = vi.fn(async (mails: Mail[]) => ({
  data: { data: mails.map((_, i) => ({ id: `mail-stapel-${i}` })) },
  error: null,
}))

export class Resend {
  emails = { send: einzelversand }
  batch = { send: stapelversand }
}
