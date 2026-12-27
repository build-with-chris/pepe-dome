import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeEach } from 'vitest'
import { prisma } from '../src/lib/prisma'
import { assertSafeTestDatabase } from './db-guard'

// SICHERHEIT: Läuft beim Laden dieser Setup-Datei, also VOR jedem Test.
// Zeigt DATABASE_URL auf eine echte (z. B. Produktions-)Datenbank, wirft das
// hier und bricht den gesamten Lauf ab, bevor irgendein `deleteMany` läuft.
// Ergebnis merken: nur eine sichere, konfigurierte DB wird tatsächlich geräumt.
const dbGuard = assertSafeTestDatabase()

// Mock IntersectionObserver for Framer Motion
global.IntersectionObserver = class IntersectionObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  takeRecords() {
    return []
  }
  unobserve() {}
} as any

// Helper to clean database
async function cleanDatabase() {
  // Ohne sichere, konfigurierte DB nichts löschen. Der Guard oben hätte einen
  // unsicheren Prod-Zugriff bereits abgebrochen; dieser Check schützt zusätzlich
  // den Fall "keine DB gesetzt" (Prisma-Mock), in dem Cleanup schlicht entfällt.
  if (!dbGuard.hasDatabase || !dbGuard.safe) {
    return
  }

  // Clean in correct order to respect foreign key constraints
  try {
    // Buchung: Karten-Journal und Protokoll verweigern DELETE per Trigger,
    // deshalb TRUNCATE. Ein CASCADE bleibt innerhalb dieser Tabellen. Das ist
    // langsam, also nur, wenn der Test dort etwas angelegt hat.
    await prisma.$executeRawUnsafe(
      `DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM trainers) OR EXISTS (SELECT 1 FROM course_offers)
          OR EXISTS (SELECT 1 FROM course_sessions) OR EXISTS (SELECT 1 FROM customers)
          OR EXISTS (SELECT 1 FROM products) OR EXISTS (SELECT 1 FROM contract_requests)
          OR EXISTS (SELECT 1 FROM mail_jobs) OR EXISTS (SELECT 1 FROM stripe_events)
          OR EXISTS (SELECT 1 FROM audit_entries) OR EXISTS (SELECT 1 FROM booking_settings)
          OR EXISTS (SELECT 1 FROM login_attempts)
        THEN
          TRUNCATE trainers, course_offers, course_sessions, customers, participants, bookings,
            products, purchases, passes, pass_entries, memberships, contract_requests, waitlist_entries,
            mail_jobs, stripe_events, audit_entries, booking_settings, login_attempts CASCADE;
        END IF;
      END $$`
    )
    await prisma.course.deleteMany({ where: { slug: { startsWith: 'testkurs-' } } })
    await prisma.newsletterEvent.deleteMany({})
    await prisma.newsletterStats.deleteMany({})
    await prisma.newsletterContent.deleteMany({})
    await prisma.articleEvent.deleteMany({})
    await prisma.newsletter.deleteMany({})
    await prisma.article.deleteMany({})
    await prisma.event.deleteMany({})
    // event_artists geht per Cascade mit den Events, die Artists selbst nicht.
    await prisma.artist.deleteMany({})
    await prisma.subscriber.deleteMany({})
    await prisma.testRecipient.deleteMany({})
    await prisma.contract.deleteMany({})
    await prisma.contractSetting.deleteMany({})
    await prisma.voucherOrder.deleteMany({})
  } catch (error) {
    // Ignore cleanup errors
    console.warn('Cleanup warning:', error)
  }
}

// Clean database before each test for isolation
beforeEach(async () => {
  await cleanDatabase()
})

// Clean up database after each test
afterEach(async () => {
  await cleanDatabase()
})

afterAll(async () => {
  // Ohne DATABASE_URL ist `prisma` der Mock aus src/lib/prisma.ts und hat kein
  // $disconnect. Nur trennen, wenn es die Methode wirklich gibt.
  const disconnect = (prisma as { $disconnect?: () => Promise<void> }).$disconnect
  if (typeof disconnect === 'function') {
    await disconnect.call(prisma)
  }
})
