// @vitest-environment node
/**
 * Was Trainer:innen mit ihren Terminen tun dürfen: absagen, ändern, abgeben,
 * Teilnehmende anschreiben. Dazu die Rolle, die Eingetragene von selbst bekommen.
 */

import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const updateUserMetadata = vi.fn()
vi.mock('server-only', () => ({}))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: () => {} }))
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  clerkClient: async () => ({ users: { updateUserMetadata } }),
}))

const { auth, currentUser } = await import('@clerk/nextjs/server')
const { buche, trageGastEin } = await import('@/lib/buchung/buchen')
const { db } = await import('@/lib/buchung/db')
const { kartenStand } = await import('@/lib/buchung/karten')
const { gibTrainerRolle } = await import('@/lib/buchung/trainer-zugang')
const { apiZugang, ladeTerminliste } = await import('@/lib/buchung/trainerbereich')
const { berlinTag, berlinZuUtc, plusTage } = await import('@/lib/buchung/zeit')
const { karte, kundin, mails, produkt, termin } = await import('../buchung-helfer')
const terminRoute = await import('@/app/api/trainer/termine/[id]/route')
const absageRoute = await import('@/app/api/trainer/termine/[id]/absage/route')
const nachrichtRoute = await import('@/app/api/trainer/termine/[id]/nachricht/route')

type Route = (request: NextRequest, kontext: { params: Promise<Record<string, string>> }) => Promise<Response>

function anmelden(role: string | null, o: { email?: string; status?: string } = {}) {
  vi.mocked(auth).mockResolvedValue({ userId: 'user-1' } as never)
  vi.mocked(currentUser).mockResolvedValue({
    id: 'user-1',
    // Kein Name im Login: Dann zählt der aus dem Trainerprofil.
    firstName: null,
    lastName: null,
    primaryEmailAddressId: 'e1',
    emailAddresses: [
      { id: 'e1', emailAddress: o.email ?? 'robin@example.org', verification: { status: o.status ?? 'verified' } },
    ],
    publicMetadata: role ? { role } : {},
  } as never)
}

async function rufe(route: Route, id: string, body: unknown, method = 'POST') {
  const antwort = await route(
    new NextRequest('http://localhost/api/trainer/x', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  )
  const { data, error } = await antwort.json()
  return { status: antwort.status, code: error?.code, data }
}

const trainer = (name = 'robin') =>
  db.trainer.create({ data: { name: `${name} Beispiel`, email: `${name}@example.org` } })
const tag = (n: number) => plusTage(berlinTag(new Date()), n)
const mittags = (n: number) => berlinZuUtc(tag(n), '12:00')

async function bucheVorOrt(sessionId: string, customerId: string, participantId: string | null = null) {
  const p = await produkt('EINZEL')
  const { booking } = await buche({
    sessionId,
    customerId,
    participantId,
    tarif: { art: 'VOR_ORT', id: p.id },
    actor: 'test',
    stripe: false,
  })
  return booking
}

const eingabe = (trainerId: string | null, o: Record<string, unknown> = {}) => ({
  tag: tag(3),
  von: '12:00',
  bis: '13:00',
  trainerId,
  note: null,
  ...o,
})
const nachricht = (buchungen: string[], o: Record<string, unknown> = {}) => ({
  nachrichtId: randomUUID(),
  text: 'Bitte bringt\nwarme Socken mit.',
  buchungen,
  ...o,
})

beforeEach(() => {
  vi.stubEnv('BUCHUNG_AKTIV', 'true')
  vi.stubEnv('BUCHUNG_TEAM_AN', 'team@example.org')
  updateUserMetadata.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('Fremde Termine und fehlende Rechte', () => {
  it('lässt weder absagen noch ändern noch schreiben', async () => {
    const [ich, andere] = [await trainer(), await trainer('mika')]
    const fremder = await termin({ startsAt: mittags(3), trainerId: andere.id })
    const b = await bucheVorOrt(fremder.id, (await kundin()).id)
    const vorher = await db.mailJob.count()
    const versuche = async () => [
      await rufe(absageRoute.POST, fremder.id, { hinweis: null }),
      await rufe(terminRoute.PATCH, fremder.id, eingabe(ich.id), 'PATCH'),
      await rufe(nachrichtRoute.POST, fremder.id, nachricht([b.id])),
    ]

    anmelden('trainer')
    for (const v of await versuche()) expect(v).toMatchObject({ status: 404, code: 'NICHT_GEFUNDEN' })
    anmelden('viewer')
    for (const v of await versuche()) expect(v.status).toBe(403)
    anmelden(null)
    for (const v of await versuche()) expect(v.status).toBe(403)

    expect(await db.courseSession.findUnique({ where: { id: fremder.id } })).toMatchObject({
      status: 'GEPLANT',
      trainerId: andere.id,
    })
    expect(await db.mailJob.count()).toBe(vorher)
  })
})

describe('Absagen', () => {
  it('löst Buchungen, gibt die Karte frei und benachrichtigt alle samt Team', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: mittags(3), trainerId: ich.id })
    const [kim, alex] = [await kundin(), await kundin()]
    const k = await karte(kim.id)
    await buche({
      sessionId: t.id,
      customerId: kim.id,
      participantId: null,
      tarif: { art: 'KARTE', id: k.id },
      actor: 'test',
      stripe: false,
    })
    await bucheVorOrt(t.id, alex.id)

    anmelden('trainer')
    expect(await rufe(absageRoute.POST, t.id, { hinweis: 'Ich bin krank.' })).toMatchObject({
      status: 200,
      data: { geloest: 2 },
    })
    expect(await db.booking.count({ where: { status: 'STORNIERT' } })).toBe(2)
    expect((await kartenStand(db, k.id)).frei).toBe(5)
    const storno = await mails('storno')
    expect(storno.map((m) => m.recipient).sort()).toEqual([kim.email, alex.email].sort())
    for (const m of storno) expect(m.text).toContain('Ich bin krank.')
    expect(await mails('team-meldung')).toMatchObject([
      { recipient: 'team@example.org', text: expect.stringContaining('robin Beispiel hat diesen Termin abgesagt.') },
    ])
    expect((await rufe(absageRoute.POST, t.id, { hinweis: null })).code).toBe('ABGESAGT')
  })

  it('geht nicht mehr, wenn der Kurs vorbei ist', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: mittags(-1), trainerId: ich.id })
    anmelden('trainer')
    expect((await rufe(absageRoute.POST, t.id, { hinweis: null })).code).toBe('NICHT_MOEGLICH')
    expect((await rufe(terminRoute.PATCH, t.id, eingabe(ich.id), 'PATCH')).code).toBe('NICHT_MOEGLICH')
  })

  it('meldet dem Team nichts, wenn es selbst absagt', async () => {
    const t = await termin({ startsAt: mittags(3) })
    anmelden('editor')
    expect((await rufe(absageRoute.POST, t.id, { hinweis: null })).status).toBe(200)
    expect(await mails('team-meldung')).toEqual([])
  })
})

describe('Ändern', () => {
  it('verlegt mit Mail an alle, lässt die Plätze aber dem Team', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: mittags(3), trainerId: ich.id, capacity: 6 })
    const kim = await kundin()
    await bucheVorOrt(t.id, kim.id)
    anmelden('trainer')
    const neu = eingabe(ich.id, { von: '15:00', bis: '16:00', note: 'Heute draußen', capacity: 99 })
    expect(await rufe(terminRoute.PATCH, t.id, neu, 'PATCH')).toMatchObject({ status: 200, data: { abgegeben: false } })
    expect(await db.courseSession.findUnique({ where: { id: t.id } })).toMatchObject({
      startsAt: berlinZuUtc(tag(3), '15:00'),
      note: 'Heute draußen',
      capacity: 6,
    })
    expect((await mails('aenderung')).map((m) => m.recipient)).toEqual([kim.email])
    expect(await mails('team-meldung')).toHaveLength(1)
  })

  it('gibt an eine Vertretung ab, aber nicht an niemanden', async () => {
    const [ich, mika] = [await trainer(), await trainer('mika')]
    const t = await termin({ startsAt: mittags(3), trainerId: ich.id })
    const kim = await kundin()
    await bucheVorOrt(t.id, kim.id)
    anmelden('trainer')
    expect((await rufe(terminRoute.PATCH, t.id, eingabe(null), 'PATCH')).code).toBe('EINGABE')
    expect((await rufe(terminRoute.PATCH, t.id, eingabe(mika.id), 'PATCH')).data).toEqual({ abgegeben: true })
    expect((await rufe(terminRoute.GET, t.id, null, 'GET')).status).toBe(404)
    expect((await mails('aenderung')).map((m) => m.recipient)).toEqual([kim.email])
    expect((await mails('trainer-meldung')).map((m) => m.recipient).sort()).toEqual([mika.email, ich.email].sort())
  })
})

describe('Nachricht', () => {
  it('geht nur an die Ausgewählten, einmal je Person und nur einmal', async () => {
    const ich = await trainer()
    const t = await termin({ startsAt: mittags(3), trainerId: ich.id, forChildren: true, area: 'KINDER' })
    const eltern = await db.customer.create({
      data: {
        email: 'eltern@example.org',
        name: 'Alex Muster',
        participants: {
          create: [
            { firstName: 'Mia', birthYear: 2018 },
            { firstName: 'Ben', birthYear: 2019 },
          ],
        },
      },
      include: { participants: true },
    })
    const andere = await db.customer.create({
      data: { email: 'andere@example.org', name: 'Kim', participants: { create: { firstName: 'Lu', birthYear: 2018 } } },
      include: { participants: true },
    })
    const kinder = [
      await bucheVorOrt(t.id, eltern.id, eltern.participants[0].id),
      await bucheVorOrt(t.id, eltern.id, eltern.participants[1].id),
    ]
    const nicht = await bucheVorOrt(t.id, andere.id, andere.participants[0].id)
    const gast = await trageGastEin({ sessionId: t.id, name: 'Sam', source: 'TEAM', actor: 'test' })

    anmelden('trainer')
    const { data } = await rufe(terminRoute.GET, t.id, null, 'GET')
    const erreichbar = data.teilnehmer.filter((p: { perMail: boolean }) => p.perMail).map((p: { id: string }) => p.id)
    expect(erreichbar.sort()).toEqual([...kinder.map((b) => b.id), nicht.id].sort())
    expect(JSON.stringify(data)).not.toMatch(/eltern@|andere@/)

    const n = nachricht([...kinder.map((b) => b.id), gast.id])
    for (let i = 0; i < 2; i += 1) {
      expect(await rufe(nachrichtRoute.POST, t.id, n)).toMatchObject({ status: 200, data: { empfaenger: 1 } })
    }
    const raus = await mails('nachricht')
    expect(raus.map((m) => m.recipient)).toEqual(['eltern@example.org'])
    expect(raus[0].text).toContain('robin Beispiel schreibt dir:')
    expect(raus[0].text).toContain('warme Socken mit.')
    expect(raus[0].text).toMatch(/Mia, Ben/)
    expect(await db.auditEntry.count({ where: { action: 'termin.nachricht' } })).toBe(1)

    expect((await rufe(nachrichtRoute.POST, t.id, nachricht([gast.id]))).code).toBe('NICHT_MOEGLICH')
    expect((await rufe(nachrichtRoute.POST, t.id, nachricht([nicht.id], { text: '  ' }))).code).toBe('EINGABE')
  })

  it('schreibt niemandem aus einem anderen Termin und macht aus HTML Text', async () => {
    const ich = await trainer()
    const [meiner, anderer] = [
      await termin({ startsAt: mittags(3), trainerId: ich.id }),
      await termin({ startsAt: mittags(4) }),
    ]
    const [kim, alex] = [await kundin(), await kundin()]
    const b = await bucheVorOrt(meiner.id, kim.id)
    const fremd = await bucheVorOrt(anderer.id, alex.id)
    anmelden('trainer')
    const n = nachricht([b.id, fremd.id], { text: '<img src=x onerror=alert(1)>' })
    expect((await rufe(nachrichtRoute.POST, meiner.id, n)).data).toEqual({ empfaenger: 1 })
    const [mail] = await mails('nachricht')
    expect(mail.recipient).toBe(kim.email)
    expect(mail.html).not.toContain('<img src=x')
  })
})

describe('Übersicht', () => {
  it('zeigt eigene Termine acht Wochen im Voraus', async () => {
    const ich = await trainer()
    for (const n of [15, 56, 57]) await termin({ startsAt: mittags(n), trainerId: ich.id })
    anmelden('trainer')
    const { kommende } = await ladeTerminliste(await apiZugang())
    expect(kommende.map((t) => t.beginn)).toEqual([mittags(15), mittags(56)].map((d) => d.toISOString()))
  })
})

describe('Rolle für Eingetragene', () => {
  it('kommt von selbst, wenn die bestätigte Adresse aktiv eingetragen ist', async () => {
    await trainer()
    anmelden(null, { email: 'Robin@Example.org' })
    expect(await gibTrainerRolle()).toBe(true)
    expect(updateUserMetadata).toHaveBeenCalledExactlyOnceWith('user-1', { publicMetadata: { role: 'trainer' } })
    expect(await db.auditEntry.count({ where: { action: 'trainer.freigeschaltet' } })).toBe(1)
  })

  it('kommt nicht bei unbestätigter, fremder oder stillgelegter Adresse und ändert keine Rolle', async () => {
    const ich = await trainer()
    anmelden(null, { status: 'unverified' })
    expect(await gibTrainerRolle()).toBe(false)
    anmelden(null, { email: 'fremd@example.org' })
    expect(await gibTrainerRolle()).toBe(false)
    anmelden('editor')
    expect(await gibTrainerRolle()).toBe(false)
    await db.trainer.update({ where: { id: ich.id }, data: { active: false } })
    anmelden(null)
    expect(await gibTrainerRolle()).toBe(false)
    expect(updateUserMetadata).not.toHaveBeenCalled()
  })
})
