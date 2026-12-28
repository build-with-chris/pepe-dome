/**
 * Subscriber API Route Handler Tests
 * Direct tests for subscriber route handlers without needing a running server
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { SubscriberStatus } from '@prisma/client'
import { POST } from '@/app/api/subscribers/route'
import { GET } from '@/app/api/subscribers/confirm/route'
import { sendConfirmationEmail } from '@/lib/email-send'

vi.mock('resend', () => import('../mail-attrappe'))

// Mock email sending to avoid actual Resend calls
vi.mock('@/lib/email-send', () => ({
  sendConfirmationEmail: vi.fn().mockResolvedValue({ id: 'mock-id' }),
  sendWelcomeEmail: vi.fn().mockResolvedValue({ id: 'mock-id' }),
}))

let ip = 0

/** Anmeldung wie aus dem Formular. Ohne fillMs verwirft der Bot-Schutz sie still. */
function signup(body: Record<string, unknown>) {
  ip += 1
  return new NextRequest('http://localhost:3000/api/subscribers', {
    method: 'POST',
    body: JSON.stringify({ fillMs: 8000, ...body }),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.0.1.${ip}` },
  })
}

describe('POST /api/subscribers', () => {
  beforeEach(() => {
    vi.mocked(sendConfirmationEmail).mockClear()
  })

  it('should create a new subscriber with valid email', async () => {
    const response = await POST(signup({ email: 'route-test@example.com' }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.error).toBeNull()

    const created = await prisma.subscriber.findUnique({
      where: { email: 'route-test@example.com' },
    })
    expect(created?.status).toBe('PENDING')
    expect(sendConfirmationEmail).toHaveBeenCalledWith(created?.id, 'http://localhost:3000')
  })

  it('should accept email with firstName and interests', async () => {
    const response = await POST(
      signup({ email: 'full-signup@example.com', firstName: 'Max', interests: ['shows-events'] })
    )

    expect(response.status).toBe(201)

    const created = await prisma.subscriber.findUnique({
      where: { email: 'full-signup@example.com' },
    })
    expect(created?.firstName).toBe('Max')
    expect(created?.interests).toEqual(['shows-events'])
  })

  it('should reject invalid email format', async () => {
    const response = await POST(signup({ email: 'not-an-email' }))
    expect(response.status).toBe(400)
  })

  it('should reject empty email', async () => {
    const response = await POST(signup({ email: '' }))
    expect(response.status).toBe(400)
  })

  /**
   * Bekannte Adressen bekommen absichtlich dieselbe Antwort wie neue. Sonst
   * könnte jeder abfragen, ob eine fremde Person den Newsletter bezieht. Was
   * wirklich passiert, zeigt sich nur in der Datenbank und beim Mailversand.
   */
  describe('known addresses get the same answer as new ones', () => {
    let newAddressAnswer: unknown

    beforeEach(async () => {
      const response = await POST(signup({ email: 'brand-new@example.com' }))
      newAddressAnswer = await response.json()
      vi.mocked(sendConfirmationEmail).mockClear()
    })

    async function expectSameAnswer(email: string) {
      const response = await POST(signup({ email }))
      expect(response.status).toBe(201)
      expect(await response.json()).toEqual(newAddressAnswer)
    }

    it('active: nothing changes and no mail is sent', async () => {
      const before = await prisma.subscriber.create({
        data: {
          email: 'duplicate-active@example.com',
          status: SubscriberStatus.ACTIVE,
          confirmedAt: new Date(),
        },
      })

      await expectSameAnswer(before.email)

      expect(await prisma.subscriber.findUnique({ where: { id: before.id } })).toEqual(before)
      expect(sendConfirmationEmail).not.toHaveBeenCalled()
    })

    it('pending: confirmation mail is sent again', async () => {
      const before = await prisma.subscriber.create({
        data: {
          email: 'pending-dup@example.com',
          status: SubscriberStatus.PENDING,
          doubleOptInToken: 'some-token',
        },
      })

      await expectSameAnswer(before.email)

      const after = await prisma.subscriber.findUnique({ where: { id: before.id } })
      expect(after?.status).toBe('PENDING')
      expect(sendConfirmationEmail).toHaveBeenCalledWith(before.id, 'http://localhost:3000')
    })

    it('unsubscribed: may sign up again, but only with a fresh confirmation', async () => {
      const before = await prisma.subscriber.create({
        data: {
          email: 'unsub-dup@example.com',
          status: SubscriberStatus.UNSUBSCRIBED,
          unsubscribedAt: new Date(),
        },
      })

      await expectSameAnswer(before.email)

      const after = await prisma.subscriber.findUnique({ where: { id: before.id } })
      expect(after?.status).toBe('PENDING')
      expect(after?.doubleOptInToken).toBeTruthy()
      expect(after?.unsubscribedAt).toBeNull()
      expect(sendConfirmationEmail).toHaveBeenCalledWith(before.id, 'http://localhost:3000')
    })
  })

  it('should include rate limit headers', async () => {
    const response = await POST(signup({ email: 'rate-limit-test@example.com' }))
    expect(response.headers.get('X-RateLimit-Limit')).toBe('5')
    expect(response.headers.get('X-RateLimit-Remaining')).toBe('4')
  })

  it('should not expose any subscriber data in response', async () => {
    const response = await POST(signup({ email: 'no-token-exposed@example.com' }))
    const body = await response.json()

    expect(Object.keys(body.data)).toEqual(['message'])
  })
})

describe('GET /api/subscribers/confirm', () => {
  it('should confirm subscriber with valid token', async () => {
    const subscriber = await prisma.subscriber.create({
      data: {
        email: 'confirm-route@example.com',
        status: SubscriberStatus.PENDING,
        doubleOptInToken: 'valid-confirm-token-123',
        doubleOptInSentAt: new Date(),
      },
    })

    const request = new NextRequest(
      'http://localhost:3000/api/subscribers/confirm?token=valid-confirm-token-123',
      { method: 'GET' }
    )

    const response = await GET(request)

    // The page /newsletter/confirm calls this route and expects JSON
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      success: true,
      email: 'confirm-route@example.com',
    })

    // Verify database updated
    const updated = await prisma.subscriber.findUnique({
      where: { id: subscriber.id },
    })
    expect(updated?.status).toBe('ACTIVE')
    expect(updated?.confirmedAt).toBeTruthy()
  })

  it('should answer with an error message for invalid token', async () => {
    const request = new NextRequest(
      'http://localhost:3000/api/subscribers/confirm?token=nonexistent-token',
      { method: 'GET' }
    )

    const response = await GET(request)

    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.success).toBe(false)
    expect(body.error.message).toBeTruthy()
  })

  it('should reject missing token parameter', async () => {
    const request = new NextRequest(
      'http://localhost:3000/api/subscribers/confirm',
      { method: 'GET' }
    )

    const response = await GET(request)
    expect(response.status).toBe(400)
  })

  it('should reject empty token', async () => {
    const request = new NextRequest(
      'http://localhost:3000/api/subscribers/confirm?token=',
      { method: 'GET' }
    )

    const response = await GET(request)
    expect(response.status).toBe(400)
  })
})
