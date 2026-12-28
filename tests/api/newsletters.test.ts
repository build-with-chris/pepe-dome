/**
 * Newsletter API Tests
 * Tests for newsletter CRUD, scheduling, and test send operations
 *
 * Ruft die Handler direkt auf. Früher gingen die Anfragen über HTTP an
 * localhost:3000. Lief dort ein Dev-Server mit der .env, schrieben die Tests in
 * die Produktionsdatenbank, am db-guard vorbei.
 */

import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma } from '../../src/lib/prisma'
import { NewsletterStatus } from '@prisma/client'
import { POST as createPOST } from '@/app/api/admin/newsletters/route'
import { PUT } from '@/app/api/admin/newsletters/[id]/route'
import { POST as schedulePOST } from '@/app/api/admin/newsletters/[id]/schedule/route'
import { GET as previewGET } from '@/app/api/admin/newsletters/[id]/preview/route'
import { POST as testSendPOST } from '@/app/api/admin/newsletters/[id]/test-send/route'
import { stapelversand } from '../mail-attrappe'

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

function anfrage(method: string, body?: unknown) {
  return new NextRequest('http://localhost:3000/api/admin/newsletters', {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

const mitId = (id: string) => ({ params: Promise.resolve({ id }) })

describe('Newsletter API', () => {
  describe('POST /api/admin/newsletters (create draft)', () => {
    it('should create a new newsletter draft', async () => {
      const response = await createPOST(anfrage('POST', {
        subject: 'Test Newsletter',
        preheader: 'Test preheader',
        heroTitle: 'Welcome',
        heroSubtitle: 'To our newsletter',
      }))

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.data).toBeDefined()
      expect(data.data.subject).toBe('Test Newsletter')
      expect(data.data.status).toBe('DRAFT')
      expect(data.data.slug).toBeDefined()
    })

    it('should validate required fields', async () => {
      const response = await createPOST(anfrage('POST', {}))

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBeDefined()
    })
  })

  describe('PUT /api/admin/newsletters/[id] (update)', () => {
    it('should update newsletter draft', async () => {
      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Original Subject',
          slug: '2025-01-original',
          status: NewsletterStatus.DRAFT,
        },
      })

      const response = await PUT(
        anfrage('PUT', {
          subject: 'Updated Subject',
          heroTitle: 'Updated Title',
        }),
        mitId(newsletter.id)
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.data.subject).toBe('Updated Subject')
      expect(data.data.heroTitle).toBe('Updated Title')
    })

    it('should prevent updating sent newsletter', async () => {
      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Sent Newsletter',
          slug: '2025-01-sent',
          status: NewsletterStatus.SENT,
          sentAt: new Date(),
        },
      })

      const response = await PUT(
        anfrage('PUT', { subject: 'Updated' }),
        mitId(newsletter.id)
      )

      expect(response.status).toBe(403)
    })
  })

  describe('POST /api/admin/newsletters/[id]/schedule', () => {
    it('should schedule newsletter for future send', async () => {
      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Schedule Test',
          slug: '2025-01-schedule-test',
          status: NewsletterStatus.DRAFT,
        },
      })

      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000) // Tomorrow

      const response = await schedulePOST(
        anfrage('POST', { scheduledAt: futureDate.toISOString() }),
        mitId(newsletter.id)
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.data.status).toBe('SCHEDULED')
      expect(data.data.scheduledAt).toBeDefined()
    })

    it('should reject past schedule time', async () => {
      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Past Schedule Test',
          slug: '2025-01-past-test',
          status: NewsletterStatus.DRAFT,
        },
      })

      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000) // Yesterday

      const response = await schedulePOST(
        anfrage('POST', { scheduledAt: pastDate.toISOString() }),
        mitId(newsletter.id)
      )

      expect(response.status).toBe(400)
    })
  })

  describe('GET /api/admin/newsletters/[id]/preview', () => {
    it('should generate HTML preview of newsletter', async () => {
      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Preview Test',
          slug: '2025-01-preview',
          status: NewsletterStatus.DRAFT,
          heroTitle: 'Test Hero',
          heroSubtitle: 'Test Subtitle',
        },
      })

      const response = await previewGET(anfrage('GET'), mitId(newsletter.id))

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/html')
      const html = await response.text()
      expect(html).toContain('Test Hero')
    })
  })

  describe('POST /api/admin/newsletters/[id]/test-send', () => {
    it('should send test email to test recipients', async () => {
      // Create test recipient
      await prisma.testRecipient.create({
        data: {
          email: 'test@example.com',
          name: 'Test User',
        },
      })

      const newsletter = await prisma.newsletter.create({
        data: {
          subject: 'Test Send',
          slug: '2025-01-test-send',
          status: NewsletterStatus.DRAFT,
        },
      })

      const response = await testSendPOST(anfrage('POST'), mitId(newsletter.id))

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.data.sent).toBe(1)
      expect(stapelversand).toHaveBeenCalledTimes(1)
      expect(stapelversand.mock.calls[0][0].map((mail) => mail.to)).toEqual(['test@example.com'])

      // Verify newsletter status hasn't changed
      const updated = await prisma.newsletter.findUnique({
        where: { id: newsletter.id },
      })
      expect(updated?.status).toBe('DRAFT')
    })
  })
})
