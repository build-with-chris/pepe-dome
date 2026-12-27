// @vitest-environment node
/**
 * Verwaltung der Kursbuchung gegen eine echte Datenbank: Rechte je Route,
 * Umsatz, CSV, Karten von Hand, Regeln.
 *
 * Clerk ist gemockt. Nacharbeiten nach der Antwort (Mails, Stripe) laufen nicht.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(), currentUser: vi.fn() }))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: () => {} }))

import { auth, currentUser } from '@clerk/nextjs/server'
import * as abos from '@/app/api/admin/buchung/abos/[id]/route'
import * as angebote from '@/app/api/admin/buchung/angebote/[id]/route'
import * as storno from '@/app/api/admin/buchung/buchungen/[id]/storno/route'
import * as csv from '@/app/api/admin/buchung/csv/route'
import * as erklaerungen from '@/app/api/admin/buchung/erklaerungen/[id]/route'
import * as korrektur from '@/app/api/admin/buchung/karten/[id]/korrektur/route'
import * as kunde from '@/app/api/admin/buchung/kunden/[id]/route'
import * as kundeBuchungen from '@/app/api/admin/buchung/kunden/[id]/buchungen/route'
import * as kundeExport from '@/app/api/admin/buchung/kunden/[id]/export/route'
import * as kundeKinder from '@/app/api/admin/buchung/kunden/[id]/kinder/route'
import * as kundeKarten from '@/app/api/admin/buchung/kunden/[id]/karten/route'
import * as kunden from '@/app/api/admin/buchung/kunden/route'
import * as mailsRoute from '@/app/api/admin/buchung/mails/[id]/route'
import * as produkt1 from '@/app/api/admin/buchung/produkte/[id]/route'
import * as produkte from '@/app/api/admin/buchung/produkte/route'
import * as regeln from '@/app/api/admin/buchung/regeln/route'
import * as absage from '@/app/api/admin/buchung/termine/[id]/absage/route'
import * as termin1 from '@/app/api/admin/buchung/termine/[id]/route'
import * as tarife from '@/app/api/admin/buchung/termine/[id]/tarife/route'
import * as termine from '@/app/api/admin/buchung/termine/route'
import * as trainer1 from '@/app/api/admin/buchung/trainer/[id]/route'
import * as trainer from '@/app/api/admin/buchung/trainer/route'
import * as erstattung from '@/app/api/admin/buchung/zahlungen/[id]/erstattung/route'
import { csvZelle, umsatz } from '@/lib/buchung/auswertung'
import { db } from '@/lib/buchung/db'
import { kartenStand } from '@/lib/buchung/karten'
import { exportiereDaten } from '@/lib/buchung/konto'
import { ladeRegeln, VORGABEN } from '@/lib/buchung/regeln'
import { berlinTag, monatsgrenzen, plusTage } from '@/lib/buchung/zeit'
import { inStunden, karte, kundin, kurs, produkt, termin } from '../buchung-helfer'

type Rolle = 'viewer' | 'editor' | 'super_admin' | 'trainer'
type Methode = 'GET' | 'POST' | 'PATCH' | 'DELETE'
type Route = Partial<Record<Methode, (r: NextRequest, k: { params: Promise<Record<string, string>> }) => Promise<Response>>>

function anmelden(role: Rolle) {
  vi.mocked(auth).mockResolvedValue({ userId: `user-${role}` } as never)
  vi.mocked(currentUser).mockResolvedValue({
    id: `user-${role}`,
    primaryEmailAddressId: 'e1',
    emailAddresses: [{ id: 'e1', emailAddress: 'team@example.org' }],
    publicMetadata: { role },
  } as never)
}

function rufe(route: Route, methode: Methode, o: { id?: string; body?: unknown; suche?: string; herkunft?: string } = {}) {
  const request = new NextRequest(`http://localhost/api/admin/buchung/x${o.suche ? `?${o.suche}` : ''}`, {
    method: methode,
    headers: { host: 'localhost', 'Content-Type': 'application/json', ...(o.herkunft && { origin: o.herkunft }) },
    ...(methode !== 'GET' && { body: JSON.stringify(o.body ?? {}) }),
  })
  return route[methode]!(request, { params: Promise.resolve({ id: o.id ?? 'gibt-es-nicht' }) })
}

beforeEach(() => {
  vi.stubEnv('BUCHUNG_AKTIV', 'true')
  anmelden('super_admin')
})
afterEach(() => vi.unstubAllEnvs())

const JETZT = new Date()
const HEUTE = berlinTag(JETZT)

describe('Rechte', () => {
  const ROUTEN: [string, Route, Methode, 'editor' | 'super_admin'][] = [
    ['Sondertermin', termine, 'POST', 'editor'],
    ['Termin ändern', termin1, 'PATCH', 'editor'],
    ['Termin absagen', absage, 'POST', 'editor'],
    ['Tarife einer Person', tarife, 'GET', 'editor'],
    ['Angebot', angebote, 'PATCH', 'editor'],
    ['Trainer anlegen', trainer, 'POST', 'super_admin'],
    ['Trainer ändern', trainer1, 'PATCH', 'super_admin'],
    ['Person anlegen', kunden, 'POST', 'editor'],
    ['Person ändern', kunde, 'PATCH', 'editor'],
    ['Konto löschen', kunde, 'DELETE', 'super_admin'],
    ['Kind anlegen', kundeKinder, 'POST', 'editor'],
    ['Datenexport', kundeExport, 'GET', 'super_admin'],
    ['Für Person buchen', kundeBuchungen, 'POST', 'editor'],
    ['Karte ausstellen', kundeKarten, 'POST', 'editor'],
    ['Guthaben korrigieren', korrektur, 'POST', 'super_admin'],
    ['Stornieren', storno, 'POST', 'editor'],
    ['Abo', abos, 'POST', 'editor'],
    ['Erstattung', erstattung, 'POST', 'super_admin'],
    ['Produkt anlegen', produkte, 'POST', 'super_admin'],
    ['Produkt ändern', produkt1, 'PATCH', 'super_admin'],
    ['Regeln', regeln, 'PATCH', 'super_admin'],
    ['Erklärung erledigen', erklaerungen, 'POST', 'editor'],
    ['Mail erneut', mailsRoute, 'POST', 'editor'],
    ['CSV', csv, 'GET', 'super_admin'],
  ]

  it.each(ROUTEN)('%s: nur mit passender Rolle', async (_name, route, methode, ab) => {
    for (const rolle of ['trainer', 'viewer', 'editor', 'super_admin'] as const) {
      anmelden(rolle)
      const { status } = await rufe(route, methode)
      const darf = rolle === 'super_admin' || (rolle === 'editor' && ab === 'editor')
      // Wer darf, scheitert erst an der leeren Eingabe oder der unbekannten Id.
      if (darf) expect([400, 404, 409], rolle).toContain(status)
      else expect(status, rolle).toBe(403)
    }
  })

  it('ohne Anmeldung, mit ausgeschalteter Buchung und von fremden Seiten geht nichts', async () => {
    expect((await rufe(kunden, 'POST', { herkunft: 'https://boese.example' })).status).toBe(403)
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)
    vi.mocked(currentUser).mockResolvedValue(null as never)
    expect((await rufe(kunden, 'POST')).status).toBe(401)
    anmelden('super_admin')
    vi.stubEnv('BUCHUNG_AKTIV', '')
    expect((await rufe(kunden, 'POST')).status).toBe(503)
  })
})

/** Buchung direkt in der Datenbank, denn hier geht es um die Auswertung. */
async function buchung(o: {
  sessionId: string
  customerId: string
  tariff: 'ONLINE' | 'VOR_ORT'
  paymentStatus: 'BEZAHLT' | 'OFFEN'
  priceCent: number
  status?: 'BESTAETIGT' | 'STORNIERT'
  lateCancel?: boolean
}) {
  const kauf =
    o.tariff === 'ONLINE'
      ? await db.purchase.create({
          data: {
            customerId: o.customerId,
            productName: 'Einzelstunde',
            amountCent: o.priceCent,
            method: 'STRIPE',
            status: 'BEZAHLT',
            paidAt: JETZT,
            stripePaymentIntentId: `pi_${Math.random()}`,
          },
        })
      : null
  return db.booking.create({ data: { status: 'BESTAETIGT', ...o, purchaseId: kauf?.id } })
}

describe('Umsatz', () => {
  it('zählt jede Zahlung einmal, zieht Erstattetes ab und lässt Offenes weg', async () => {
    const s = await termin({ startsAt: JETZT })
    const personen = await Promise.all(Array.from({ length: 5 }, () => kundin()))
    const basis = { sessionId: s.id, priceCent: 2000 }
    await buchung({ ...basis, customerId: personen[0].id, tariff: 'ONLINE', paymentStatus: 'BEZAHLT' })
    await buchung({ ...basis, customerId: personen[1].id, tariff: 'VOR_ORT', paymentStatus: 'BEZAHLT', priceCent: 1500 })
    await buchung({ ...basis, customerId: personen[2].id, tariff: 'VOR_ORT', paymentStatus: 'OFFEN' })
    const vorOrt = { ...basis, tariff: 'VOR_ORT', paymentStatus: 'BEZAHLT', status: 'STORNIERT', priceCent: 700 } as const
    await buchung({ ...vorOrt, customerId: personen[3].id, lateCancel: false })
    await buchung({ ...vorOrt, customerId: personen[4].id, lateCancel: true })
    await db.purchase.create({
      data: {
        customerId: personen[0].id,
        productName: 'Karte',
        amountCent: 9000,
        refundedCent: 4000,
        method: 'BAR',
        status: 'TEILERSTATTET',
        paidAt: JETZT,
      },
    })
    await db.purchase.create({
      data: { customerId: personen[0].id, productName: 'Abgebrochen', amountCent: 5000, method: 'STRIPE' },
    })

    expect(await umsatz(monatsgrenzen(JETZT))).toEqual({
      kaeufeCent: 11_000,
      erstattetCent: 4000,
      vorOrtCent: 2200,
      summeCent: 9200,
    })
  })
})

describe('CSV', () => {
  it('entschärft Zellen, die wie Formeln anfangen', () => {
    for (const boese of ['=1+1', '+49', '-2', '@SUM(A1)', '\tx']) expect(csvZelle(boese)).toBe(`"'${boese}"`)
    expect(csvZelle('Kim "Test"; Muster')).toBe('"Kim ""Test""; Muster"')
    expect(csvZelle(null)).toBe('""')
  })

  it('liefert Buchungen und Zahlungen mit BOM und Semikolon und protokolliert den Export', async () => {
    const s = await termin({ startsAt: JETZT })
    const person = await kundin({ name: '=HYPERLINK("x")' })
    await buchung({ sessionId: s.id, customerId: person.id, tariff: 'VOR_ORT', paymentStatus: 'BEZAHLT', priceCent: 1550 })

    for (const art of ['buchungen', 'zahlungen']) {
      const antwort = await rufe(csv, 'GET', { suche: `art=${art}&von=${HEUTE}&bis=${HEUTE}` })
      expect(antwort.status).toBe(200)
      expect(antwort.headers.get('content-disposition')).toContain(`${art}-${HEUTE}`)
      const bytes = Buffer.from(await antwort.arrayBuffer())
      expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
      const zeilen = bytes.toString('utf8').trim().split('\r\n')
      expect(zeilen).toHaveLength(2)
      expect(zeilen[1]).toContain(`"'=HYPERLINK(""x"")";"${person.email}"`)
      expect(zeilen[1]).toContain('"15,50"')
    }
    expect(await db.auditEntry.count({ where: { action: 'csv.exportiert', actor: 'team:user-super_admin' } })).toBe(2)
    expect((await rufe(csv, 'GET', { suche: `art=buchungen&von=${HEUTE}&bis=2020-01-01` })).status).toBe(400)
  })
})

describe('Karten von Hand', () => {
  it('Übernahme aus Eversports gibt Guthaben, aber keinen Umsatz', async () => {
    anmelden('editor')
    const person = await kundin()
    const p = await produkt('KARTE', { priceCent: 9000, units: 5 })
    const basis = { productId: p.id, gueltigBis: null, key: crypto.randomUUID() }
    const uebernahme = { id: person.id, body: { ...basis, art: 'UEBERNAHME', units: 3 } }
    expect((await rufe(kundeKarten, 'POST', uebernahme)).status).toBe(200)
    // Noch einmal abgesendet entsteht keine zweite Karte.
    expect((await rufe(kundeKarten, 'POST', uebernahme)).status).toBe(200)
    expect(await db.pass.count()).toBe(1)

    const uebernommen = await db.pass.findFirstOrThrow({ include: { entries: true } })
    expect(uebernommen.purchaseId).toBeNull()
    expect(uebernommen.entries[0]).toMatchObject({ units: 3, reason: 'Übernahme aus Eversports', actor: 'team:user-editor' })
    expect((await umsatz(monatsgrenzen(new Date()))).summeCent).toBe(0)

    expect((await rufe(kundeKarten, 'POST', { id: person.id, body: { ...basis, key: crypto.randomUUID(), art: 'BAR', units: 5 } })).status).toBe(200)
    expect((await umsatz(monatsgrenzen(new Date()))).summeCent).toBe(9000)
  })

  it('trägt ein Kind ein und gibt die interne Notiz nur in der Auskunft durch das Team heraus', async () => {
    const person = await kundin()
    const body = { firstName: 'Mika', birthYear: new Date().getFullYear() - 8, emergencyPhone: '089 123456' }
    expect((await rufe(kundeKinder, 'POST', { id: person.id, body })).status).toBe(200)
    expect(await db.participant.findFirstOrThrow()).toMatchObject({ firstName: 'Mika', customerId: person.id })
    await db.customer.update({ where: { id: person.id }, data: { internalNote: 'Zahlt immer bar' } })
    expect(JSON.stringify(await exportiereDaten(person.id))).not.toContain('Zahlt immer bar')
    expect((await exportiereDaten(person.id)).interneNotiz).toContain('Notiz des Teams')
    expect((await exportiereDaten(person.id, { mitNotiz: true })).interneNotiz).toBe('Zahlt immer bar')
  })

  it('gilt bis zum Ende des gewählten Tages und nie rückwirkend', async () => {
    const person = await kundin()
    const p = await produkt('KARTE')
    const bis = plusTage(HEUTE, 30)
    const body = { productId: p.id, art: 'BAR', units: 5, key: crypto.randomUUID() }
    await rufe(kundeKarten, 'POST', { id: person.id, body: { ...body, gueltigBis: bis } })
    const { validUntil } = await db.pass.findFirstOrThrow()
    expect(berlinTag(validUntil)).toBe(bis)
    expect(berlinTag(new Date(validUntil.getTime() + 1000))).toBe(plusTage(bis, 1))
    const alt = await rufe(kundeKarten, 'POST', { id: person.id, body: { ...body, gueltigBis: plusTage(HEUTE, -1) } })
    expect(alt.status).toBe(400)
  })

  it('zählt eine doppelt gesendete Korrektur einmal und verlangt einen Grund', async () => {
    const k = await karte((await kundin()).id, 5)
    const body = { units: 2, reason: 'Kurs ist ausgefallen', key: crypto.randomUUID() }
    expect((await rufe(korrektur, 'POST', { id: k.id, body: { ...body, reason: ' ' } })).status).toBe(400)
    const antworten = await Promise.all([1, 2].map(() => rufe(korrektur, 'POST', { id: k.id, body })))
    for (const a of antworten) expect(await a.json()).toMatchObject({ data: { guthaben: 7 } })
    expect((await kartenStand(db, k.id)).guthaben).toBe(7)
    expect(await db.auditEntry.count({ where: { action: 'karte.korrigiert' } })).toBe(1)
    await rufe(korrektur, 'POST', { id: k.id, body: { ...body, units: -1, key: crypto.randomUUID() } })
    expect((await kartenStand(db, k.id)).guthaben).toBe(6)
  })
})

describe('Storno und Erstattung durch das Team', () => {
  it('nach der Frist erstattet nur ein Super Admin aus Kulanz', async () => {
    const s = await termin({ startsAt: inStunden(2, JETZT) })
    const b = await buchung({
      sessionId: s.id,
      customerId: (await kundin()).id,
      tariff: 'ONLINE',
      paymentStatus: 'BEZAHLT',
      priceCent: 2000,
    })
    anmelden('editor')
    expect((await rufe(storno, 'POST', { id: b.id, body: { trotzFrist: true } })).status).toBe(403)
    anmelden('super_admin')
    expect((await rufe(storno, 'POST', { id: b.id, body: { trotzFrist: true } })).status).toBe(200)
    expect(await db.booking.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ status: 'STORNIERT', lateCancel: false })
  })

  it('innerhalb der Frist storniert auch ein Editor kostenlos, danach ohne Haken zu spät', async () => {
    anmelden('editor')
    for (const [stunden, lateCancel] of [
      [72, false],
      [2, true],
    ] as const) {
      const b = await buchung({
        sessionId: (await termin({ startsAt: inStunden(stunden, JETZT) })).id,
        customerId: (await kundin()).id,
        tariff: 'ONLINE',
        paymentStatus: 'BEZAHLT',
        priceCent: 2000,
      })
      expect((await rufe(storno, 'POST', { id: b.id, body: { trotzFrist: false } })).status).toBe(200)
      expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).lateCancel).toBe(lateCancel)
    }
  })

  it('vermerkt eine Rückgabe in bar beim zweiten Klick nicht noch einmal', async () => {
    const person = await kundin()
    const kauf = await db.purchase.create({
      data: { customerId: person.id, productName: 'Karte', amountCent: 9000, method: 'BAR', status: 'BEZAHLT', paidAt: JETZT },
    })
    const body = { betragCent: 3000, einheiten: 0, bisherCent: 0 }
    expect((await rufe(erstattung, 'POST', { id: kauf.id, body })).status).toBe(200)
    expect((await rufe(erstattung, 'POST', { id: kauf.id, body })).status).toBe(409)
    expect((await db.purchase.findUniqueOrThrow({ where: { id: kauf.id } })).refundedCent).toBe(3000)
  })
})

describe('Personen und offene Aufgaben', () => {
  it('bucht für eine Person mit ihrer Karte und auf Wunsch über die Plätze hinaus', async () => {
    anmelden('editor')
    const s = await termin({ startsAt: inStunden(48, JETZT), capacity: 1 })
    const [a, b] = [await kundin(), await kundin()]
    for (const person of [a, b]) await karte(person.id, 5, { validUntil: inStunden(500, JETZT) })
    const wahl = async (customerId: string) => {
      const antwort = await rufe(tarife, 'GET', { id: s.id, suche: `person=${customerId}` })
      const [{ art, id }] = (await antwort.json()).data
      return { sessionId: s.id, tarif: { art, id } }
    }
    const buche = async (customerId: string, ueberbuchen: boolean) =>
      (await rufe(kundeBuchungen, 'POST', { id: customerId, body: { ...(await wahl(customerId)), ueberbuchen } })).status

    expect((await wahl(a.id)).tarif.art).toBe('KARTE')
    expect(await buche(a.id, false)).toBe(200)
    expect(await buche(b.id, false)).toBe(409)
    expect(await buche(b.id, true)).toBe(200)
    expect(await db.booking.count({ where: { sessionId: s.id, status: 'BESTAETIGT', source: 'TEAM' } })).toBe(2)
  })

  it('legt Personen klein geschrieben und nur einmal an, gibt Auskunft und löscht', async () => {
    const body = { name: 'Kim Test', email: 'Kim.Test@Example.org', phone: null }
    const { data } = await (await rufe(kunden, 'POST', { body })).json()
    expect((await db.customer.findUniqueOrThrow({ where: { id: data.id } })).email).toBe('kim.test@example.org')
    expect((await rufe(kunden, 'POST', { body })).status).toBe(409)
    expect((await rufe(kunde, 'PATCH', { id: data.id, body: { internalNote: 'Ruft lieber an' } })).status).toBe(200)

    const auskunft = await (await rufe(kundeExport, 'GET', { id: data.id })).json()
    expect(auskunft.person.email).toBe('kim.test@example.org')
    expect(await db.auditEntry.count({ where: { action: 'konto.exportiert', entityId: data.id } })).toBe(1)

    const geloescht = await rufe(kunde, 'DELETE', { id: data.id })
    expect(await geloescht.json()).toEqual({ data: { offenerLogin: null } })
    expect((await rufe(kunde, 'PATCH', { id: data.id, body: { internalNote: 'x' } })).status).toBe(404)
  })

  it('hakt Erklärungen einmal ab und stellt nur gescheiterte Mails neu ein', async () => {
    const e = await db.contractRequest.create({
      data: { type: 'KUENDIGUNG', name: 'Kim Test', email: 'kim@example.org', contract: 'Abo' },
    })
    expect((await rufe(erklaerungen, 'POST', { id: e.id })).status).toBe(200)
    expect((await rufe(erklaerungen, 'POST', { id: e.id })).status).toBe(409)
    expect((await db.contractRequest.findUniqueOrThrow({ where: { id: e.id } })).handledBy).toBe('user-super_admin')

    const mail = (status: 'FEHLGESCHLAGEN' | 'UNZUSTELLBAR') =>
      db.mailJob.create({
        data: { key: status, status, kind: 'storno', recipient: 'kim@example.org', subject: 's', text: 't', html: 'h', attempts: 6 },
      })
    const gescheitert = await mail('FEHLGESCHLAGEN')
    expect((await rufe(mailsRoute, 'POST', { id: gescheitert.id })).status).toBe(200)
    expect(await db.mailJob.findUniqueOrThrow({ where: { id: gescheitert.id } })).toMatchObject({ status: 'OFFEN', attempts: 0 })
    expect((await rufe(mailsRoute, 'POST', { id: (await mail('UNZUSTELLBAR')).id })).status).toBe(409)
  })
})

describe('Regeln, Produkte, Termine', () => {
  it('speichert nur gültige Regeln und protokolliert sie', async () => {
    expect((await rufe(regeln, 'PATCH', { body: { ...VORGABEN, stornoStunden: -1 } })).status).toBe(400)
    expect((await rufe(regeln, 'PATCH', { body: { stornoStunden: 12 } })).status).toBe(400)
    expect(await ladeRegeln(db)).toEqual(VORGABEN)
    expect((await rufe(regeln, 'PATCH', { body: { ...VORGABEN, stornoStunden: 12 } })).status).toBe(200)
    expect((await ladeRegeln(db)).stornoStunden).toBe(12)
    expect(await db.auditEntry.count({ where: { action: 'regeln.geaendert' } })).toBe(1)
  })

  it('nimmt nur ganze Cent und lässt die Art eines Produkts stehen', async () => {
    const neu = { type: 'EINZEL', name: 'Test', description: null, area: null, active: true, sortOrder: 0 }
    expect((await rufe(produkte, 'POST', { body: { ...neu, priceCent: 12.5 } })).status).toBe(400)
    expect((await rufe(produkte, 'POST', { body: { ...neu, priceCent: 20 } })).status).toBe(400)
    expect((await rufe(produkte, 'POST', { body: { ...neu, priceCent: 1250 } })).status).toBe(200)
    const { id } = await db.product.findFirstOrThrow()
    expect((await rufe(produkt1, 'PATCH', { id, body: { ...neu, type: 'SCHNUPPER', priceCent: 0 } })).status).toBe(409)
    expect((await rufe(produkt1, 'PATCH', { id, body: { ...neu, active: false, priceCent: 1500 } })).status).toBe(200)
    expect(await db.product.findFirstOrThrow()).toMatchObject({ type: 'EINZEL', active: false, priceCent: 1500 })
  })

  it('versteht Uhrzeiten als Berliner Zeit und hält Sondertermine aus dem Abgleich heraus', async () => {
    const k = await kurs()
    const jahr = Number(HEUTE.slice(0, 4)) + 1
    const body = { courseId: k.id, von: '18:00', bis: '19:30', capacity: 8, trainerId: null, note: null }
    for (const [tag, utc] of [
      [`${jahr}-01-15`, '17:00'],
      [`${jahr}-07-15`, '16:00'],
    ]) {
      expect((await rufe(termine, 'POST', { body: { ...body, tag } })).status).toBe(200)
      expect(await db.courseSession.count({ where: { startsAt: new Date(`${tag}T${utc}:00Z`), manual: true } })).toBe(1)
    }
    // Gleiche Zeit noch einmal, Ende vor Beginn, Vergangenheit.
    expect((await rufe(termine, 'POST', { body: { ...body, tag: `${jahr}-01-15` } })).status).toBe(409)
    expect((await rufe(termine, 'POST', { body: { ...body, tag: `${jahr}-01-16`, bis: '17:00' } })).status).toBe(400)
    expect((await rufe(termine, 'POST', { body: { ...body, tag: '2020-01-15' } })).status).toBe(400)

    await rufe(angebote, 'PATCH', {
      id: k.id,
      body: { bookable: true, area: 'CAPOEIRA', capacity: 5, forChildren: false, urbanSports: true, wellpass: false, trainerId: null },
    })
    expect(await db.courseSession.count({ where: { courseId: k.id, capacity: 8 } })).toBe(2)
  })

  it('ändert an einem laufenden Kurs noch die Plätze, aber nicht die Zeit', async () => {
    const start = new Date(Math.floor(JETZT.getTime() / 60_000) * 60_000 - 10 * 60_000)
    const s = await termin({ startsAt: start })
    const uhr = (d: Date) => d.toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
    const body = { tag: berlinTag(start), von: uhr(s.startsAt), bis: uhr(s.endsAt), capacity: 12, trainerId: null, note: null }
    expect((await rufe(termin1, 'PATCH', { id: s.id, body })).status).toBe(200)
    expect((await db.courseSession.findUniqueOrThrow({ where: { id: s.id } })).capacity).toBe(12)
    const spaeter = { ...body, tag: plusTage(body.tag, 1) }
    expect((await rufe(termin1, 'PATCH', { id: s.id, body: spaeter })).status).toBe(409)
  })
})
