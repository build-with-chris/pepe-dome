// @vitest-environment node
/**
 * Konto, Kursplan, regelmäßige Aufgaben und Schutz der Routen.
 */

import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const angemeldet = vi.hoisted(() => ({ kunde: null as unknown }))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: () => {} }))
vi.mock('@/lib/buchung/kunden-auth', async () => {
  const { BuchungsFehler } = await import('@/lib/buchung/fehler')
  return {
    brauchtKunde: async () => {
      if (!angemeldet.kunde) throw new BuchungsFehler('NICHT_ANGEMELDET')
      return angemeldet.kunde
    },
  }
})

import { POST as buchen } from '@/app/api/buchung/buchen/route'
import { GET as kalender } from '@/app/api/buchung/buchungen/[id]/kalender/route'
import { POST as stornieren } from '@/app/api/buchung/buchungen/[id]/stornieren/route'
import { GET as cron } from '@/app/api/cron/buchung/route'
import { DELETE as kindWeg } from '@/app/api/konto/kinder/[id]/route'
import { POST as vertrag } from '@/app/api/vertrag/route'
import { POST as resendWebhook } from '@/app/api/webhooks/resend/route'
import { erinnereTeilnehmende, informiereTrainer, loescheAlteKonten, pflegeKarten, raeumeAuf } from '@/lib/buchung/aufgaben'
import { buche } from '@/lib/buchung/buchen'
import { db } from '@/lib/buchung/db'
import { anonymisiere, exportiereDaten, ladeKonto } from '@/lib/buchung/konto'
import { ladeKursplan, ladeTermin } from '@/lib/buchung/kursplan'
import { speichereRegeln } from '@/lib/buchung/regeln'
import { aendereTermin, storniere } from '@/lib/buchung/stornieren'
import { abo, inStunden, JETZT, karte, kundin, mails, produkt, termin } from '../buchung-helfer'

const seite = 'http://localhost:3004'
function anfrage(pfad: string, o: { body?: unknown; herkunft?: string | null; kopf?: Record<string, string> } = {}) {
  const herkunft = o.herkunft === undefined ? seite : o.herkunft
  return new NextRequest(`${seite}${pfad}`, {
    method: 'POST',
    body: JSON.stringify(o.body ?? {}),
    headers: { host: 'localhost:3004', ...(herkunft ? { origin: herkunft } : {}), ...o.kopf },
  })
}
const mit = (id?: string) => ({ params: Promise.resolve((id ? { id } : {}) as Record<string, string>) })

async function gebucht(startsAt = inStunden(72), jetzt = JETZT) {
  const [t, k, p] = [await termin({ startsAt }), await kundin(), await produkt('EINZEL')]
  const { booking } = await buche({
    sessionId: t.id,
    customerId: k.id,
    participantId: null,
    tarif: { art: 'VOR_ORT', id: p.id },
    actor: 'k',
    stripe: false,
    jetzt,
  })
  await db.booking.update({ where: { id: booking.id }, data: { createdAt: jetzt } })
  return { t, k, p, booking }
}

beforeEach(() => {
  vi.stubEnv('BUCHUNG_AKTIV', 'true')
  angemeldet.kunde = null
})

describe('Routen', () => {
  it('antworten bei ausgeschaltetem Schalter nicht', async () => {
    vi.stubEnv('BUCHUNG_AKTIV', '')
    expect((await buchen(anfrage('/api/buchung/buchen'), mit())).status).toBe(503)
  })

  it('verlangen Anmeldung und die eigene Herkunft', async () => {
    expect((await buchen(anfrage('/api/buchung/buchen'), mit())).status).toBe(401)
    angemeldet.kunde = await kundin()
    const fremd = await buchen(anfrage('/api/buchung/buchen', { herkunft: 'https://boese.example' }), mit())
    expect(fremd.status).toBe(403)
    const ohne = anfrage('/api/buchung/buchen', { herkunft: null, kopf: { 'sec-fetch-site': 'cross-site' } })
    expect((await buchen(ohne, mit())).status).toBe(403)
  })

  it('nehmen keinen Preis aus dem Browser an', async () => {
    const [t, k, p] = [await termin({ startsAt: inStunden(72, new Date()) }), await kundin(), await produkt('EINZEL', { priceCent: 2000 })]
    angemeldet.kunde = k
    const body = { sessionId: t.id, tarif: { art: 'VOR_ORT', id: p.id, priceCent: 1 }, priceCent: 1, agb: true }
    expect((await buchen(anfrage('/api/buchung/buchen', { body }), mit())).status).toBe(200)
    expect((await db.booking.findFirstOrThrow()).priceCent).toBe(2000)
  })

  it('geben fremde Buchungen und Kinder nicht her', async () => {
    const { booking } = await gebucht(inStunden(72, new Date()), new Date())
    const fremd = await kundin()
    const kind = await db.participant.create({ data: { customerId: booking.customerId!, firstName: 'Mika', birthYear: 2019 } })
    angemeldet.kunde = fremd
    expect((await stornieren(anfrage('/x'), mit(booking.id))).status).toBe(404)
    expect((await kalender(new NextRequest(`${seite}/x`), mit(booking.id))).status).toBe(404)
    expect((await kindWeg(anfrage('/x'), mit(kind.id))).status).toBe(404)
    expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('BESTAETIGT')
    expect(await db.participant.count()).toBe(1)
  })

  it('schützen den Cron mit dem Geheimnis', async () => {
    vi.stubEnv('CRON_SECRET', 'nur-fuer-tests')
    const ruf = (auth?: string) =>
      cron(new NextRequest(`${seite}/api/cron/buchung`, { headers: auth ? { authorization: auth } : {} }))
    expect((await ruf()).status).toBe(401)
    expect((await ruf('Bearer falsch')).status).toBe(401)
    vi.stubEnv('BUCHUNG_AKTIV', '')
    expect(await (await ruf('Bearer nur-fuer-tests')).json()).toEqual({ ausgeschaltet: true })
  })

  it('vermerken eine unzustellbare Buchungsmail nur mit gültiger Signatur', async () => {
    const geheim = Buffer.from('nur-fuer-tests')
    vi.stubEnv('RESEND_WEBHOOK_SECRET', `whsec_${geheim.toString('base64')}`)
    await db.mailJob.create({
      data: {
        key: 'b',
        kind: 'x',
        recipient: 'a@example.org',
        subject: 's',
        text: 't',
        html: 'h',
        status: 'GESENDET',
        resendId: 're_1',
      },
    })
    const body = JSON.stringify({ type: 'email.bounced', data: { email_id: 're_1', bounce: { type: 'Permanent' } } })
    const zeit = String(Math.floor(Date.now() / 1000))
    const echt = createHmac('sha256', geheim).update(`msg_1.${zeit}.${body}`).digest('base64')
    const ruf = (signatur: string) =>
      resendWebhook(
        new NextRequest(`${seite}/api/webhooks/resend`, {
          method: 'POST',
          body,
          headers: { 'svix-id': 'msg_1', 'svix-timestamp': zeit, 'svix-signature': `v1,${signatur}` },
        })
      )
    expect((await ruf('falsch')).status).toBe(401)
    expect((await db.mailJob.findFirstOrThrow()).status).toBe('GESENDET')
    expect((await ruf(echt)).status).toBe(200)
    expect((await db.mailJob.findFirstOrThrow()).status).toBe('UNZUSTELLBAR')
  })

  it('bestätigen eine Kündigung ohne Anmeldung per Mail', async () => {
    const body = { type: 'KUENDIGUNG', name: 'Kim', email: 'KIM@example.org ', contract: 'Abo Capoeira' }
    expect((await vertrag(anfrage('/api/vertrag', { body }), mit())).status).toBe(200)
    expect(await db.contractRequest.findFirstOrThrow()).toMatchObject({ email: 'kim@example.org', handledAt: null })
    expect((await mails('erklaerung'))[0]).toMatchObject({ recipient: 'kim@example.org' })
    expect(await mails('team')).toHaveLength(1)
    expect((await mails('erklaerung'))[0].text).toContain('kein laufendes Abo gefunden')
  })

  it('nennen in der Kündigungsbestätigung das Enddatum, aber nicht auf der Seite', async () => {
    const k = await kundin()
    const a = await abo(k.id)
    await db.membership.update({ where: { id: a.id }, data: { paidUntil: new Date('2099-03-31T10:00:00Z') } })
    const body = { type: 'KUENDIGUNG', name: 'Kim', email: k.email, contract: 'Abo' }
    const antwort = await vertrag(anfrage('/api/vertrag', { body }), mit())
    expect(await antwort.text()).not.toContain('2099')
    expect((await mails('erklaerung'))[0].text).toContain('endet am 31. März 2099')
    expect((await mails('team'))[0].text).toContain('31. März 2099')
  })
})

describe('Kursplan', () => {
  it('zeigt Lage ohne Namen und nur veröffentlichte, buchbare Kurse', async () => {
    const { t, k } = await gebucht()
    const weg = await termin({ startsAt: inStunden(73) })
    await db.courseOffer.update({ where: { courseId: weg.courseId }, data: { bookable: false } })
    const plan = await ladeKursplan(JETZT, inStunden(24 * 7), JETZT)
    expect(plan.map((p) => p.id)).toEqual([t.id])
    expect(JSON.stringify(plan)).not.toContain(k.name)
    await expect(ladeTermin(weg.id, null, null, JETZT)).rejects.toMatchObject({ code: 'NICHT_GEFUNDEN' })
  })

  it('zeigt nach abgebrochener Bezahlung den eigenen Platz und das Schnupperangebot wieder', async () => {
    const t = await termin({ capacity: 1 })
    const [a, b, p] = [await kundin(), await kundin(), await produkt('SCHNUPPER')]
    const wunsch = {
      sessionId: t.id,
      customerId: a.id,
      participantId: null,
      tarif: { art: 'ONLINE', id: p.id },
      actor: 'k',
      stripe: true,
      jetzt: JETZT,
    } as const
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_nur_fuer_tests')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_nur_fuer_tests')
    await buche(wunsch)
    expect((await ladeTermin(t.id, b, null, JETZT)).lage).toBe('AUSGEBUCHT')
    const eigen = await ladeTermin(t.id, a, null, JETZT)
    expect(eigen.lage).toBe('WENIGE')
    expect(eigen.tarife.map((x) => x.id)).toContain(p.id)
    await buche(wunsch)
    expect(await db.booking.count({ where: { status: 'RESERVIERT' } })).toBe(1)
    // Ein zweiter Termin bekommt das Schnupperangebot nicht noch einmal.
    const anderer = await termin({ startsAt: inStunden(80) })
    expect((await ladeTermin(anderer.id, a, null, JETZT)).tarife.map((x) => x.id)).not.toContain(p.id)
  })

  it('zeigt eigene Karten nur der eigenen Person und kein fremdes Kind', async () => {
    const t = await termin()
    const [a, b] = [await kundin(), await kundin()]
    await karte(a.id, 3)
    const kind = await db.participant.create({ data: { customerId: a.id, firstName: 'Mika', birthYear: 2019 } })
    expect((await ladeTermin(t.id, a, null, JETZT)).tarife[0]).toMatchObject({ art: 'KARTE', frei: 3 })
    expect((await ladeTermin(t.id, b, null, JETZT)).tarife).toEqual([])
    await expect(ladeTermin(t.id, b, kind.id, JETZT)).rejects.toMatchObject({ code: 'NICHT_GEFUNDEN' })
  })
})

describe('Erinnerungen', () => {
  it('kommen einmal, und nach einer Verlegung noch einmal', async () => {
    const { t, booking, k } = await gebucht()
    await erinnereTeilnehmende(JETZT)
    expect(await mails('erinnerung')).toHaveLength(0)
    const kurzVorher = inStunden(50)
    await erinnereTeilnehmende(kurzVorher)
    await erinnereTeilnehmende(kurzVorher)
    expect(await mails('erinnerung')).toHaveLength(1)
    await aendereTermin({
      sessionId: t.id,
      aenderung: { startsAt: inStunden(74), endsAt: inStunden(75) },
      actor: 'team',
      jetzt: kurzVorher,
    })
    await erinnereTeilnehmende(inStunden(51))
    expect(await mails('erinnerung')).toHaveLength(2)
    await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: inStunden(51) })
    expect(await erinnereTeilnehmende(inStunden(52))).toBe(0)
  })

  it('bleiben aus, wenn jemand sie abbestellt oder gerade erst gebucht hat', async () => {
    const { k } = await gebucht()
    await db.customer.update({ where: { id: k.id }, data: { reminders: false } })
    await gebucht(inStunden(10))
    expect(await erinnereTeilnehmende(inStunden(60))).toBe(0)
    await speichereRegeln(db, { erinnerungStunden: 0 })
    expect(await erinnereTeilnehmende(JETZT)).toBe(0)
  })

  it('gehen mit Namensliste an die Trainerin und fragen nach fehlender Anwesenheit', async () => {
    const tr = await db.trainer.create({ data: { name: 'Robin', email: 'robin@example.org' } })
    const { t, k, booking } = await gebucht()
    await db.courseSession.update({ where: { id: t.id }, data: { trainerId: tr.id } })
    await informiereTrainer(inStunden(60))
    await informiereTrainer(inStunden(61))
    const [liste, ...rest] = await mails('trainer')
    expect(rest).toEqual([])
    expect(liste.text).toContain(k.name)
    expect(liste.text).not.toContain(k.email)
    await informiereTrainer(inStunden(76))
    await informiereTrainer(inStunden(77))
    expect(await mails('trainer-meldung')).toHaveLength(1)
    await db.mailJob.deleteMany()
    await db.booking.update({ where: { id: booking.id }, data: { attendance: 'ANWESEND' } })
    await informiereTrainer(inStunden(78))
    expect(await mails('trainer-meldung')).toHaveLength(0)
  })
})

describe('Pflege', () => {
  it('kündigt den Ablauf einer Karte einmal an und lässt sie dann ablaufen', async () => {
    const k = await kundin()
    await karte(k.id, 4, { validUntil: inStunden(24 * 10) })
    await pflegeKarten(JETZT)
    await pflegeKarten(JETZT)
    expect(await mails('karte')).toHaveLength(1)
    expect(await pflegeKarten(inStunden(24 * 11))).toBe(4)
    expect(await pflegeKarten(inStunden(24 * 11))).toBe(0)
  })

  it('löscht alte Mails, aber keine offenen', async () => {
    const mail = { recipient: 'a@example.org', subject: 's', text: 't', html: 'h', kind: 'x', createdAt: inStunden(-24 * 100) }
    await db.mailJob.createMany({
      data: [
        { ...mail, key: 'alt', status: 'GESENDET' },
        { ...mail, key: 'offen', status: 'OFFEN' },
      ],
    })
    await raeumeAuf(JETZT)
    expect((await mails()).map((m) => m.key)).toEqual(['offen'])
  })
})

describe('Löschfristen', () => {
  const in2031 = new Date('2031-01-02T09:00:00Z')

  it('löscht Erklärungen drei Jahre nach Jahresende', async () => {
    const e = { type: 'WIDERRUF' as const, name: 'Kim', email: 'kim@example.org', contract: 'x' }
    await db.contractRequest.createMany({
      data: [
        { ...e, createdAt: new Date('2027-12-31T12:00:00Z') },
        { ...e, createdAt: new Date('2028-01-01T12:00:00Z') },
      ],
    })
    await raeumeAuf(new Date('2030-12-31T12:00:00Z'))
    expect(await db.contractRequest.count()).toBe(2)
    await raeumeAuf(in2031)
    expect(await db.contractRequest.count()).toBe(1)
  })

  it('löscht nur Konten, die drei Jahre lang niemand genutzt hat', async () => {
    const [alt, neu, mitAbo] = [await kundin(), await kundin(), await kundin()]
    await abo(mitAbo.id)
    await db.membership.updateMany({ data: { updatedAt: new Date('2027-05-01T12:00:00Z') } })
    for (const [id, jahr] of [[alt.id, 2027], [neu.id, 2028], [mitAbo.id, 2027]] as const) {
      await db.customer.update({ where: { id }, data: { updatedAt: new Date(`${jahr}-05-01T12:00:00Z`) } })
    }
    expect(await loescheAlteKonten(in2031)).toBe(1)
    const weg = await db.customer.findMany({ where: { anonymizedAt: { not: null } } })
    expect(weg.map((w) => w.id)).toEqual([alt.id])
  })
})

describe('Konto', () => {
  it('zeigt nur Eigenes', async () => {
    const { booking, k } = await gebucht()
    await gebucht()
    const konto = await ladeKonto(k, JETZT)
    expect(konto.kommend.map((b) => b.id)).toEqual([booking.id])
    expect(JSON.stringify(konto)).not.toContain('internalNote')
  })

  it('löscht erst, wenn nichts mehr offen ist, und behält Belege ohne Namen', async () => {
    const { k, booking } = await gebucht()
    const weg = () => anonymisiere({ customerId: k.id, actor: 'k', jetzt: JETZT })
    await expect(weg()).rejects.toMatchObject({ code: 'NICHT_MOEGLICH' })
    await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: JETZT })
    const c = await karte(k.id, 1)
    await expect(weg()).rejects.toThrow()
    await db.pass.update({ where: { id: c.id }, data: { validUntil: inStunden(-1) } })
    await weg()
    const danach = await exportiereDaten(k.id)
    expect(JSON.stringify(danach)).not.toContain(k.name)
    expect(JSON.stringify(danach)).not.toContain(k.email)
    expect(danach.buchungen).toHaveLength(1)
    expect(await db.mailJob.count({ where: { recipient: k.email } })).toBe(0)
  })
})
