/**
 * Resend-Webhooks für Tests, signiert wie von Resend (Svix).
 *
 * Die Route prüft die Signatur, sobald RESEND_WEBHOOK_SECRET gesetzt ist, und
 * über die `.env` ist es das auch im Testlauf. Deshalb ein eigenes Secret.
 */

import crypto from 'crypto'
import { NextRequest } from 'next/server'

const SECRET_BYTES = Buffer.from('nur-fuer-tests')

/** In beforeEach setzen: vi.stubEnv('RESEND_WEBHOOK_SECRET', TEST_WEBHOOK_SECRET) */
export const TEST_WEBHOOK_SECRET = `whsec_${SECRET_BYTES.toString('base64')}`

export function signierterWebhook(payload: unknown): NextRequest {
  const body = JSON.stringify(payload)
  const id = 'msg_test'
  const zeit = String(Math.floor(Date.now() / 1000))
  const signatur = crypto
    .createHmac('sha256', SECRET_BYTES)
    .update(`${id}.${zeit}.${body}`)
    .digest('base64')

  return new NextRequest('http://localhost:3000/api/webhooks/resend', {
    method: 'POST',
    body,
    headers: { 'svix-id': id, 'svix-timestamp': zeit, 'svix-signature': `v1,${signatur}` },
  })
}
