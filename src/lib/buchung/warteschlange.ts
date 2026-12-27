/**
 * Versandwarteschlange für alle Buchungsmails.
 *
 * Eingestellt wird in derselben Transaktion wie die Buchung: Entweder gibt es
 * beides oder nichts. Verschickt wird gleich nach der Antwort und zur
 * Sicherheit noch einmal im Cron. Der eindeutige Schlüssel und der
 * Idempotency-Key bei Resend verhindern doppelte Mails.
 */

import type { MailJob } from '@prisma/client'
import { db, type Db } from './db'
import type { Mail } from './mails'
import { teamAdresse } from './schalter'

/** Wartezeit nach dem n-ten Fehlversuch in Minuten. Danach ist Schluss. */
const PAUSEN = [1, 5, 30, 120, 360]
const MINUTE = 60_000

export async function stelleEin(
  d: Db,
  job: {
    key: string
    kind: string
    an: string
    mail: Mail
    bookingId?: string
    sessionId?: string
    sendAfter?: Date
  }
): Promise<void> {
  await d.mailJob.createMany({
    data: [
      {
        key: job.key,
        kind: job.kind,
        recipient: job.an,
        ...job.mail,
        bookingId: job.bookingId,
        sessionId: job.sessionId,
        sendAfter: job.sendAfter ?? new Date(),
      },
    ],
    skipDuplicates: true,
  })
}

/** Direkt vor dem Versand: Stimmt der Anlass noch? */
async function nochAktuell(job: MailJob, jetzt: Date): Promise<boolean> {
  if (job.kind === 'erinnerung' && job.bookingId) {
    const b = await db.booking.findUnique({
      where: { id: job.bookingId },
      include: { session: true, customer: true },
    })
    return Boolean(
      b &&
        b.status === 'BESTAETIGT' &&
        b.session.status === 'GEPLANT' &&
        b.session.startsAt > jetzt &&
        b.customer?.reminders &&
        // Der Schlüssel enthält den Beginn. Wurde verlegt, gibt es eine neue.
        job.key.endsWith(String(b.session.startsAt.getTime()))
    )
  }
  if (job.kind === 'trainer' && job.sessionId) {
    const s = await db.courseSession.findUnique({ where: { id: job.sessionId } })
    return Boolean(
      s && s.status === 'GEPLANT' && s.startsAt > jetzt && job.key.endsWith(String(s.startsAt.getTime()))
    )
  }
  if (job.kind === 'angebot') {
    const w = await db.waitlistEntry.findUnique({ where: { id: job.key.split(':')[1] } })
    return Boolean(w && w.status === 'ANGEBOTEN' && w.offerUntil && w.offerUntil > jetzt)
  }
  return true
}

export interface Versand {
  gesendet: number
  verworfen: number
  fehlgeschlagen: number
}

type Sender = (job: MailJob) => Promise<{ id?: string; fehler?: string }>

/** Über Resend. Erst hier geladen, weil das Modul ohne API-Key beim Import wirft. */
const ueberResend: Sender = async (job) => {
  const { resend, DEFAULT_FROM_EMAIL } = await import('@/lib/resend')
  const { data, error } = await resend.emails.send(
    {
      from: DEFAULT_FROM_EMAIL,
      to: job.recipient,
      replyTo: teamAdresse(),
      subject: job.subject,
      text: job.text,
      html: job.html,
    },
    { idempotencyKey: `buchung-${job.id}` }
  )
  return error ? { fehler: error.message } : { id: data?.id }
}

export async function versende(
  { hoechstens = 30, jetzt = new Date(), sende = ueberResend, pauseMs = 550 } = {} as {
    hoechstens?: number
    jetzt?: Date
    sende?: Sender
    pauseMs?: number
  }
): Promise<Versand> {
  const ergebnis: Versand = { gesendet: 0, verworfen: 0, fehlgeschlagen: 0 }
  const faellig = {
    status: 'OFFEN' as const,
    sendAfter: { lte: jetzt },
    OR: [{ lockedUntil: null }, { lockedUntil: { lt: jetzt } }],
  }
  const jobs = await db.mailJob.findMany({
    where: faellig,
    orderBy: { sendAfter: 'asc' },
    take: hoechstens,
  })

  for (const job of jobs) {
    // Nur wer die Zeile hier bekommt, verschickt. Läufe können sich überlappen.
    const { count } = await db.mailJob.updateMany({
      where: { id: job.id, ...faellig },
      data: { lockedUntil: new Date(jetzt.getTime() + 5 * MINUTE), attempts: { increment: 1 } },
    })
    if (count === 0) continue

    if (!(await nochAktuell(job, jetzt))) {
      await db.mailJob.update({ where: { id: job.id }, data: { status: 'VERWORFEN', lockedUntil: null } })
      ergebnis.verworfen += 1
      continue
    }

    const antwort = await sende(job).catch((e: unknown) => ({
      id: undefined,
      fehler: e instanceof Error ? e.message : 'Unbekannter Fehler',
    }))
    if (antwort.fehler) {
      const pause = PAUSEN[job.attempts]
      await db.mailJob.update({
        where: { id: job.id },
        data: {
          lastError: antwort.fehler.slice(0, 500),
          lockedUntil: null,
          ...(pause === undefined
            ? { status: 'FEHLGESCHLAGEN' }
            : { sendAfter: new Date(jetzt.getTime() + pause * MINUTE) }),
        },
      })
      ergebnis.fehlgeschlagen += 1
    } else {
      await db.mailJob.update({
        where: { id: job.id },
        data: { status: 'GESENDET', sentAt: new Date(), resendId: antwort.id, lockedUntil: null, lastError: null },
      })
      ergebnis.gesendet += 1
    }
    // Resend erlaubt zwei Mails pro Sekunde.
    if (pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs))
  }
  return ergebnis
}
