// @vitest-environment node
/**
 * Trainerbereich über die Routen, gegen eine echte Datenbank: Wer sieht was,
 * wer darf ändern, und bleiben Kontaktdaten draußen?
 */

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: () => {} }))
vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(), currentUser: vi.fn() }))

const { auth, currentUser } = await import('@clerk/nextjs/server')
const { buche, trageGastEin } = await import('@/lib/buchung/buchen')
const { db } = await import('@/lib/buchung/db')
const { kartenStand } = await import('@/lib/buchung/karten')
const { apiZugang, ladeTerminliste } = await import('@/lib/buchung/trainerbereich')
const { berlinTag, berlinZuUtc, plusTage } = await import('@/lib/buchung/zeit')
const { karte, kundin, produkt, termin } = await import('../buchung-helfer')
const detailRoute = await import('@/app/api/trainer/termine/[id]/route')
const gastRoute = await import('@/app/api/trainer/termine/[id]/gast/route')
const anwesenheitRoute = await import('@/app/api/trainer/buchungen/[id]/anwesenheit/route')
const partnerRoute = await import('@/app/api/trainer/buchungen/[id]/partner/route')
const bezahltRoute = await import('@/app/api/trainer/buchungen/[id]/bezahlt/route')

type Route = (request: NextRequest, kontext: { params: Promise<Record<string, string>> }) => Promise<Response>

function anmelden(role: string | null, email = 'robin@example.org') {
  vi.mocked(auth).mockResolvedValue({ userId: role ? `user-${role}` : null } as never)
  vi.mocked(currentUser).mockResolvedValue(
    role
      ? ({
          id: `user-${role}`,
          primaryEmailAddressId: 'e1',
          emailAddresses: [{ id: 'e1', emailAddress: email }],
          publicMetadata: { role },
        } as never)
      : null
  )
}

async function rufe(route: Route, id: string, body?: unknown) {
  const antwort = await route(
    new NextRequest('http://localhost/api/trainer/x', {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  )
  const text = await antwort.text()
  const { data, error } = JSON.parse(text)
  return { status: antwort.status, code: error?.code, data, text }
}

const trainer = (name = 'robin') =>
  db.trainer.create({ data: { name: `${name} Beispiel`, email: `${name}@example.org` } })
/** Heute um zwölf in Berlin, damit die Anwesenheit offen ist. */
const heute = () => berlinZuUtc(berlinTag(new Date()), '12:00')
const gast = (sessionId: string, source: 'TEAM' | 'URBAN_SPORTS' = 'URBAN_SPORTS') =>
  trageGastEin({ sessionId, name: 'Sam Beispiel', source, actor: 'test' })

beforeEach(() => vi.stubEnv('BUCHUNG_AKTIV', 'true'))
afterEach(() => vi.unstubAllEnvs())

describe('Rechte', () => {
  it('zeigt Trainern nur eigene Termine und verrät fremde nicht', async () => {
    const [ich, andere] = [await trainer(), await trainer('mika')]
    const meiner = await termin({ startsAt: heute(), trainerId: ich.id })
    const fremder = await termin({ startsAt: heute(), trainerId: andere.id })
    const ohne = await termin({ startsAt: heute() })
    const buchung = await gast(fremder.id)

    // Groß geschrieben, wie es aus dem Login kommen kann.
    anmelden('trainer', 'Robin@Example.org')
    expect((await rufe(detailRoute.GET, meiner.id)).status).toBe(200)
    for (const id of [fremder.id, ohne.id]) {
      expect(await rufe(detailRoute.GET, id)).toMatchObject({ status: 404, code: 'NICHT_GEFUNDEN' })
    }
    const versuche = [
      await rufe(gastRoute.POST, fremder.id, { name: 'Kai', herkunft: 'TEAM' }),
      await rufe(anwesenheitRoute.POST, buchung.id, { anwesenheit: 'ANWESEND' }),
      await rufe(partnerRoute.POST, buchung.id, { status: 'BILDSCHIRM_GESEHEN' }),
      await rufe(bezahltRoute.POST, buchung.id, { bezahlt: true }),
    ]
    for (const v of versuche) expect(v).toMatchObject({ status: 404, code: 'NICHT_GEFUNDEN' })
    expect(await db.booking.findMany()).toMatchObject([{ attendance: 'OFFEN', partnerStatus: 'AUSSTEHEND' }])
  })

  it('zeigt ohne aktive Trainerzeile gar nichts, auch keine Termine ohne Trainer', async () => {
    const ich = await trainer()
    await db.trainer.update({ where: { id: ich.id }, data: { active: false } })
    const meiner = await termin({ startsAt: heute(), trainerId: ich.id })
    const ohne = await termin({ startsAt: heute() })
    anmelden('trainer')
    for (const id of [meiner.id, ohne.id]) expect((await rufe(detailRoute.GET, id)).status).toBe(404)
    expect(await ladeTerminliste(await apiZugang())).toEqual({ heute: [], kommende: [], vergangene: [] })
  })

  it('lässt viewer alles sehen und nichts ändern', async () => {
    const t = await termin({ startsAt: heute() })
    const b = await gast(t.id)
    anmelden('viewer')
    expect((await rufe(detailRoute.GET, t.id)).data).toMatchObject({ darfAendern: false, angemeldet: 1 })
    const versuche = [
      await rufe(gastRoute.POST, t.id, { name: 'Kai', herkunft: 'TEAM' }),
      await rufe(anwesenheitRoute.POST, b.id, { anwesenheit: 'ANWESEND' }),
      await rufe(partnerRoute.POST, b.id, { status: 'BILDSCHIRM_GESEHEN' }),
      await rufe(bezahltRoute.POST, b.id, { bezahlt: true }),
    ]
    for (const v of versuche) expect(v.status).toBe(403)
    expect(await db.booking.findMany()).toMatchObject([{ attendance: 'OFFEN', partnerStatus: 'AUSSTEHEND' }])
  })

  it('sperrt ohne Anmeldung und ohne Rolle', async () => {
    const t = await termin({ startsAt: heute() })
    anmelden(null)
    expect((await rufe(detailRoute.GET, t.id)).status).toBe(401)
    anmelden('none')
    expect((await rufe(detailRoute.GET, t.id)).status).toBe(403)
  })

  it('lässt editor jeden Termin bearbeiten und überbuchen, Trainer nicht überbuchen', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: heute(), capacity: 1, trainerId: ich.id })
    const kim = await kundin()
    const p = await produkt('EINZEL', { priceCent: 1500 })
    const { booking } = await buche({
      sessionId: t.id,
      customerId: kim.id,
      participantId: null,
      tarif: { art: 'VOR_ORT', id: p.id },
      actor: 'test',
      stripe: false,
      team: true,
    })
    const neu = { name: 'Kai Beispiel', herkunft: 'WELLPASS', partnerRef: 'W-1' }

    anmelden('trainer')
    expect(await rufe(gastRoute.POST, t.id, neu)).toMatchObject({ status: 409, code: 'AUSGEBUCHT' })
    expect((await rufe(gastRoute.POST, t.id, { ...neu, ueberbuchen: true })).status).toBe(403)

    anmelden('editor')
    expect((await rufe(anwesenheitRoute.POST, booking.id, { anwesenheit: 'ANWESEND' })).data.anwesenheit).toBe('ANWESEND')
    const bezahlt = await rufe(bezahltRoute.POST, booking.id, { bezahlt: true })
    expect(bezahlt.data.vorOrt).toEqual({ betragCent: 1500, bezahlt: true })
    expect((await rufe(bezahltRoute.POST, booking.id, { bezahlt: false })).data.vorOrt.bezahlt).toBe(false)
    expect((await rufe(gastRoute.POST, t.id, neu)).code).toBe('AUSGEBUCHT')
    expect((await rufe(gastRoute.POST, t.id, { ...neu, ueberbuchen: true })).status).toBe(200)
    expect((await rufe(detailRoute.GET, t.id)).data).toMatchObject({ angemeldet: 2, plaetze: 1 })
  })
})

describe('Teilnehmerliste', () => {
  it('nennt bei Kindern Elternteil und Notfallnummer, aber keine weiteren Kontaktdaten', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: heute(), trainerId: ich.id, area: 'KINDER', forChildren: true })
    const jahr = Number(berlinTag(new Date()).slice(0, 4))
    const eltern = await db.customer.create({
      data: {
        email: 'geheim@example.org',
        name: 'Alex Muster',
        phone: '089 1111111',
        emergencyPhone: '089 2222222',
        internalNote: 'nur intern',
        participants: { create: { firstName: 'Mia', birthYear: jahr - 9 } },
      },
      include: { participants: true },
    })
    const k = await karte(eltern.id)
    const { booking } = await buche({
      sessionId: t.id,
      customerId: eltern.id,
      participantId: eltern.participants[0].id,
      tarif: { art: 'KARTE', id: k.id },
      actor: 'test',
      stripe: false,
      team: true,
    })

    anmelden('trainer')
    const antworten = [
      await rufe(detailRoute.GET, t.id),
      await rufe(anwesenheitRoute.POST, booking.id, { anwesenheit: 'ANWESEND' }),
      // Beim zweiten Mal liefert die Logik die Buchung samt Kundenzeile zurück.
      await rufe(anwesenheitRoute.POST, booking.id, { anwesenheit: 'ANWESEND' }),
    ]
    expect(antworten[0].data.teilnehmer).toMatchObject([
      { name: 'Mia', kind: { alter: 9, eltern: 'Alex Muster', notfall: '089 2222222' }, karteFrei: 4 },
    ])
    for (const { status, text } of antworten) {
      expect(status).toBe(200)
      expect(text).not.toMatch(/geheim@example\.org|1111111|nur intern/)
    }
  })

  it('zeigt bei Erwachsenen keine Notfallnummer', async () => {
    const t = await termin({ startsAt: heute() })
    const kim = await kundin()
    await db.customer.update({ where: { id: kim.id }, data: { emergencyPhone: '089 3333333' } })
    const p = await produkt('SCHNUPPER', { priceCent: 1000 })
    await buche({
      sessionId: t.id,
      customerId: kim.id,
      participantId: null,
      tarif: { art: 'VOR_ORT', id: p.id },
      actor: 'test',
      stripe: false,
      team: true,
    })
    anmelden('editor')
    const { data, text } = await rufe(detailRoute.GET, t.id)
    expect(text).not.toContain('3333333')
    expect(data.teilnehmer[0].marken).toEqual(['Schnupperstunde', 'vom Team'])
  })

  it('entwertet über die Route genau eine Einheit, auch bei Doppeltipp', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: heute(), trainerId: ich.id })
    const kim = await kundin()
    const k = await karte(kim.id)
    const { booking } = await buche({
      sessionId: t.id,
      customerId: kim.id,
      participantId: null,
      tarif: { art: 'KARTE', id: k.id },
      actor: 'test',
      stripe: false,
      team: true,
    })
    anmelden('trainer')
    const da = () => rufe(anwesenheitRoute.POST, booking.id, { anwesenheit: 'ANWESEND' })
    const doppelt = await Promise.all([da(), da()])
    for (const { data } of doppelt) expect(data).toMatchObject({ anwesenheit: 'ANWESEND', karteFrei: 4 })
    expect(await db.passEntry.count({ where: { passId: k.id, type: 'ENTWERTUNG' } })).toBe(1)
    expect(await kartenStand(db, k.id)).toEqual({ guthaben: 4, zurueckgelegt: 0, frei: 4 })

    await rufe(anwesenheitRoute.POST, booking.id, { anwesenheit: 'OFFEN' })
    expect(await kartenStand(db, k.id)).toEqual({ guthaben: 5, zurueckgelegt: 1, frei: 4 })
  })

  it('lässt „vom Partner bestätigt“ nicht setzen und nicht überschreiben', async () => {
    const t = await termin({ startsAt: heute() })
    const b = await gast(t.id)
    anmelden('super_admin')
    const verboten = await rufe(partnerRoute.POST, b.id, { status: 'VOM_PARTNER_BESTAETIGT' })
    expect(verboten).toMatchObject({ status: 400, code: 'EINGABE' })
    const gesehen = await rufe(partnerRoute.POST, b.id, { status: 'BILDSCHIRM_GESEHEN' })
    expect(gesehen.data.partner).toEqual({ name: 'Urban Sports', status: 'BILDSCHIRM_GESEHEN' })

    await db.booking.update({ where: { id: b.id }, data: { partnerStatus: 'VOM_PARTNER_BESTAETIGT' } })
    expect((await rufe(partnerRoute.POST, b.id, { status: 'AUSSTEHEND' })).code).toBe('NICHT_MOEGLICH')
    expect((await rufe(detailRoute.GET, t.id)).data.teilnehmer[0].partner.status).toBe('VOM_PARTNER_BESTAETIGT')
  })

  it('sperrt die Anwesenheit vor dem Kurstag', async () => {
    const morgen = berlinZuUtc(plusTage(berlinTag(new Date()), 1), '12:00')
    const t = await termin({ startsAt: morgen })
    const b = await gast(t.id)
    anmelden('editor')
    expect((await rufe(detailRoute.GET, t.id)).data.zuFrueh).toBe(true)
    expect((await rufe(anwesenheitRoute.POST, b.id, { anwesenheit: 'ANWESEND' })).code).toBe('ZU_FRUEH')
  })
})

describe('Übersicht', () => {
  it('teilt nach Tagen auf und zählt offene Anwesenheit', async () => {
    const tag = (n: number) => berlinZuUtc(plusTage(berlinTag(new Date()), n), '12:00')
    const jetzt = heute()
    for (const n of [-15, -14, 0, 14, 15]) await termin({ startsAt: tag(n) })
    const alt = await db.courseSession.findFirstOrThrow({ where: { startsAt: tag(-14) } })
    await trageGastEin({ sessionId: alt.id, name: 'Sam', source: 'TEAM', actor: 'test', jetzt: tag(-14) })

    anmelden('viewer')
    const liste = await ladeTerminliste(await apiZugang(), jetzt)
    expect(liste.heute).toHaveLength(1)
    expect(liste.kommende.map((t) => t.beginn)).toEqual([tag(14).toISOString()])
    expect(liste.vergangene).toMatchObject([{ id: alt.id, vorbei: true, angemeldet: 1, offen: 1 }])
  })
})
