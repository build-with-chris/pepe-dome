/**
 * Subscriber API Tests
 * Tests for subscriber signup, confirmation, unsubscribe, and admin list endpoints
 *
 * Ruft die Handler direkt auf. Früher gingen die Anfragen über HTTP an
 * localhost:3000. Lief dort ein Dev-Server mit der .env, schrieben die Tests in
 * die Produktionsdatenbank, am db-guard vorbei.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '../../src/lib/prisma'
import { generateOptInToken } from '../../src/lib/subscribers'
import { POST as signupPOST } from '@/app/api/subscribers/route'
import { GET as confirmGET } from '@/app/api/subscribers/confirm/route'
import { POST as unsubscribePOST } from '@/app/api/subscribers/unsubscribe/route'
import { GET as adminListGET } from '@/app/api/admin/subscribers/route'

// Ein Login allein reicht nicht: requireApiRole liest die Rolle ueber
// currentUser() aus den publicMetadata.
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn().mockResolvedValue({ userId: 'test-admin-user' }),
  currentUser: vi.fn().mockResolvedValue({
    id: 'test-admin-user',
    emailAddresses: [],
    publicMetadata: { role: 'super_admin' },
  }),
}))

vi.mock('resend', () => import('../mail-attrappe'))

function postJson(path: string, body: unknown) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('Subscriber API', () => {
  describe('POST /api/subscribers (signup)', () => {
    it('should create a new subscriber with valid email', async () => {
      const response = await signupPOST(
        postJson('/api/subscribers', {
          email: 'test@example.com',
          firstName: 'Test User',
          fillMs: 8000,
        })
      )

      expect(response.status).toBe(201)
      const subscriber = await prisma.subscriber.findUnique({
        where: { email: 'test@example.com' },
      })
      expect(subscriber?.firstName).toBe('Test User')
      expect(subscriber?.status).toBe('PENDING')
    })

    it('should reject invalid email format', async () => {
      const response = await signupPOST(
        postJson('/api/subscribers', { email: 'invalid-email', fillMs: 8000 })
      )

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBeDefined()
    })

    it('should not create a second record for a known email', async () => {
      const email = 'duplicate@example.com'
      await prisma.subscriber.create({
        data: {
          email,
          status: 'ACTIVE',
          doubleOptInToken: generateOptInToken(),
        },
      })

      const response = await signupPOST(postJson('/api/subscribers', { email, fillMs: 8000 }))

      // Absichtlich dieselbe Antwort wie bei einer neuen Adresse
      expect(response.status).toBe(201)
      expect(await prisma.subscriber.count({ where: { email } })).toBe(1)
    })
  })

  describe('GET /api/subscribers/confirm (double opt-in)', () => {
    it('should confirm subscriber with valid token', async () => {
      const token = generateOptInToken()
      await prisma.subscriber.create({
        data: {
          email: 'confirm@example.com',
          status: 'PENDING',
          doubleOptInToken: token,
          doubleOptInSentAt: new Date(),
        },
      })

      const response = await confirmGET(
        new NextRequest(`http://localhost:3000/api/subscribers/confirm?token=${token}`)
      )

      expect(response.status).toBe(200)
      const subscriber = await prisma.subscriber.findFirst({
        where: { email: 'confirm@example.com' },
      })
      expect(subscriber?.status).toBe('ACTIVE')
      expect(subscriber?.confirmedAt).toBeTruthy()
    })

    it('should reject invalid token', async () => {
      const response = await confirmGET(
        new NextRequest('http://localhost:3000/api/subscribers/confirm?token=invalid-token')
      )

      expect(response.status).toBe(400)
    })
  })

  describe('POST /api/subscribers/unsubscribe', () => {
    it('should unsubscribe active subscriber', async () => {
      const subscriber = await prisma.subscriber.create({
        data: {
          email: 'unsubscribe@example.com',
          status: 'ACTIVE',
          confirmedAt: new Date(),
        },
      })

      const response = await unsubscribePOST(
        postJson('/api/subscribers/unsubscribe', { token: subscriber.unsubscribeToken })
      )

      expect(response.status).toBe(200)
      const updated = await prisma.subscriber.findUnique({
        where: { id: subscriber.id },
      })
      expect(updated?.status).toBe('UNSUBSCRIBED')
      expect(updated?.unsubscribedAt).toBeTruthy()
    })

    it('should not unsubscribe by email address alone', async () => {
      const subscriber = await prisma.subscriber.create({
        data: { email: 'fremd@example.com', status: 'ACTIVE', confirmedAt: new Date() },
      })

      const byField = await unsubscribePOST(
        postJson('/api/subscribers/unsubscribe', { email: subscriber.email })
      )
      expect(byField.status).toBe(400)

      const asToken = await unsubscribePOST(
        postJson('/api/subscribers/unsubscribe', { token: subscriber.email })
      )
      expect((await asToken.json()).unsubscribed).toBe(false)

      const unchanged = await prisma.subscriber.findUnique({ where: { id: subscriber.id } })
      expect(unchanged?.status).toBe('ACTIVE')
    })
  })

  describe('GET /api/admin/subscribers (admin list)', () => {
    beforeEach(async () => {
      // Create test subscribers
      await prisma.subscriber.createMany({
        data: [
          {
            email: 'active1@example.com',
            status: 'ACTIVE',
            confirmedAt: new Date(),
          },
          {
            email: 'active2@example.com',
            status: 'ACTIVE',
            confirmedAt: new Date(),
          },
          {
            email: 'pending@example.com',
            status: 'PENDING',
            doubleOptInToken: generateOptInToken(),
          },
        ],
      })
    })

    it('should return paginated subscriber list', async () => {
      const response = await adminListGET(
        new NextRequest('http://localhost:3000/api/admin/subscribers?page=1&limit=10')
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.data).toBeDefined()
      expect(data.meta.pagination).toBeDefined()
      expect(data.meta.pagination.total).toBe(3)
    })

    it('should filter by status', async () => {
      const response = await adminListGET(
        new NextRequest('http://localhost:3000/api/admin/subscribers?status=ACTIVE')
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.data).toHaveLength(2)
      expect(data.data.every((s: any) => s.status === 'ACTIVE')).toBe(true)
    })
  })
})
