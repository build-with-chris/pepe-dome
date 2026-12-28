/**
 * Integration Test: Complete Subscriber Journey
 *
 * Tests the full end-to-end flow from signup to unsubscribe
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { prisma } from '@/lib/prisma'
import { sendWelcomeEmail, sendNewsletter } from '@/lib/email-send'
import { POST as signupPOST } from '@/app/api/subscribers/route'
import { GET as confirmGET } from '@/app/api/subscribers/confirm/route'
import { POST as unsubscribePOST } from '@/app/api/subscribers/unsubscribe/route'
import { NextRequest } from 'next/server'
import { einzelversand } from '../mail-attrappe'

vi.mock('resend', () => import('../mail-attrappe'))

/** So lange braucht ein Mensch fürs Formular. Ohne den Wert greift der Bot-Schutz. */
const FILL_MS = 8000

describe('Integration: Complete Subscriber Journey', () => {
  const testEmail = 'journey-test@example.com'
  let subscriberId: string
  let confirmToken: string

  beforeEach(async () => {
    einzelversand.mockClear()

    // Clean up any existing test data
    await prisma.subscriber.deleteMany({
      where: { email: testEmail },
    })
  })

  it('should complete full subscriber lifecycle', async () => {
    // STEP 1: User signs up via form
    const signupRequest = new NextRequest('http://localhost:3000/api/subscribers', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        firstName: 'Integration',
        interests: ['Shows & Events'],
        fillMs: FILL_MS,
      }),
    })

    const signupResponse = await signupPOST(signupRequest)
    expect(signupResponse.status).toBe(201)

    const signupData = await signupResponse.json()
    expect(signupData.error).toBeNull()

    // Verify subscriber created with PENDING status
    const pendingSubscriber = await prisma.subscriber.findUnique({
      where: { email: testEmail },
    })

    expect(pendingSubscriber).toBeTruthy()
    expect(pendingSubscriber!.status).toBe('PENDING')
    expect(pendingSubscriber!.doubleOptInToken).toBeTruthy()
    expect(pendingSubscriber!.firstName).toBe('Integration')

    subscriberId = pendingSubscriber!.id
    confirmToken = pendingSubscriber!.doubleOptInToken!

    // STEP 2: Signup has sent the confirmation email with the personal link
    expect(einzelversand).toHaveBeenCalledTimes(1)
    const confirmationMail = einzelversand.mock.calls[0][0]
    expect(confirmationMail.to).toBe(testEmail)
    expect(confirmationMail.text).toContain(`/newsletter/confirm?token=${confirmToken}`)
    expect(pendingSubscriber!.doubleOptInSentAt).toBeTruthy()

    // STEP 3: User clicks confirmation link
    const confirmRequest = new NextRequest(
      `http://localhost:3000/api/subscribers/confirm?token=${confirmToken}`,
      { method: 'GET' }
    )

    const confirmResponse = await confirmGET(confirmRequest)
    // The page /newsletter/confirm calls this route and expects JSON
    expect(confirmResponse.status).toBe(200)
    expect(await confirmResponse.json()).toMatchObject({ success: true, email: testEmail })

    // Verify subscriber now ACTIVE
    const activeSubscriber = await prisma.subscriber.findUnique({
      where: { id: subscriberId },
    })

    expect(activeSubscriber!.status).toBe('ACTIVE')
    expect(activeSubscriber!.confirmedAt).toBeTruthy()

    // Opening the link again must not end in an error page
    const secondClick = await confirmGET(new NextRequest(confirmRequest.url))
    expect(secondClick.status).toBe(200)

    // STEP 4: Welcome email sent
    const welcomeEmailResult = await sendWelcomeEmail(subscriberId)
    expect(welcomeEmailResult.error).toBeNull()

    // STEP 5: Create and send a newsletter
    const newsletter = await prisma.newsletter.create({
      data: {
        slug: 'integration-test-newsletter',
        subject: 'Integration Test Newsletter',
        status: 'DRAFT',
      },
    })

    // Send newsletter to subscriber
    const sendResult = await sendNewsletter(newsletter.id, {
      testRecipients: [testEmail],
      dryRun: true, // Don't actually send in tests
    })

    expect(sendResult.success).toBeGreaterThan(0)
    expect(sendResult.total).toBe(1)

    // STEP 6: User clicks unsubscribe, identified by the token from the mail
    const unsubscribeRequest = new NextRequest(
      `http://localhost:3000/api/subscribers/unsubscribe?token=${activeSubscriber!.unsubscribeToken}`,
      { method: 'POST' }
    )

    const unsubscribeResponse = await unsubscribePOST(unsubscribeRequest)
    expect(unsubscribeResponse.status).toBe(200)
    expect(await unsubscribeResponse.json()).toEqual({ success: true, unsubscribed: true })

    // Verify subscriber unsubscribed
    const unsubscribedSubscriber = await prisma.subscriber.findUnique({
      where: { id: subscriberId },
    })

    expect(unsubscribedSubscriber!.status).toBe('UNSUBSCRIBED')
    expect(unsubscribedSubscriber!.unsubscribedAt).toBeTruthy()

    // The old confirmation link is no new consent
    const clickAfterUnsubscribe = await confirmGET(new NextRequest(confirmRequest.url))
    expect(clickAfterUnsubscribe.status).toBe(400)
    expect((await prisma.subscriber.findUnique({ where: { id: subscriberId } }))!.status).toBe(
      'UNSUBSCRIBED'
    )

    // STEP 7: Verify unsubscribed user doesn't receive newsletters
    const secondNewsletter = await prisma.newsletter.create({
      data: {
        slug: 'second-integration-test-newsletter',
        subject: 'Second Test Newsletter',
        status: 'DRAFT',
      },
    })

    // The only subscriber is unsubscribed, so there is nobody left to send to
    await expect(sendNewsletter(secondNewsletter.id, { dryRun: true })).rejects.toThrow(
      'No recipients found'
    )
  })

  it('should handle invalid confirmation token', async () => {
    // Create pending subscriber
    const subscriber = await prisma.subscriber.create({
      data: {
        email: 'invalid-token-test@example.com',
        status: 'PENDING',
        doubleOptInToken: 'valid-token-123',
      },
    })

    // Try to confirm with invalid token
    const confirmRequest = new NextRequest(
      'http://localhost:3000/api/subscribers/confirm?token=invalid-token',
      { method: 'GET' }
    )

    const confirmResponse = await confirmGET(confirmRequest)
    expect(confirmResponse.status).toBe(400)
    expect((await confirmResponse.json()).success).toBe(false)

    // Verify subscriber still PENDING
    const stillPending = await prisma.subscriber.findUnique({
      where: { id: subscriber.id },
    })

    expect(stillPending!.status).toBe('PENDING')
    expect(stillPending!.confirmedAt).toBeNull()
  })

  it('should answer a duplicate signup like the first one, without a second record', async () => {
    // First signup
    const firstRequest = new NextRequest('http://localhost:3000/api/subscribers', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        fillMs: FILL_MS,
      }),
    })

    const firstResponse = await signupPOST(firstRequest)
    expect(firstResponse.status).toBe(201)

    // Second signup with same email
    const secondRequest = new NextRequest('http://localhost:3000/api/subscribers', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        fillMs: FILL_MS,
      }),
    })

    const secondResponse = await signupPOST(secondRequest)

    // Same answer on purpose: otherwise anyone could look up who is subscribed
    expect(secondResponse.status).toBe(201)
    expect(await secondResponse.json()).toEqual(await firstResponse.json())

    expect(await prisma.subscriber.count({ where: { email: testEmail } })).toBe(1)

    // Still pending, so the confirmation mail goes out again
    expect(einzelversand).toHaveBeenCalledTimes(2)
  })
})
