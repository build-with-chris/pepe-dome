// @vitest-environment node
/**
 * Plätze, Karten, Abos, Warteliste und Mails gegen eine echte Datenbank.
 * Sperren, Teilindizes und Trigger zeigt der Prisma-Mock nicht.
 */

import { describe, expect, it } from 'vitest'
import { setzeAnwesenheit, setzePartnerStatus, setzeVorOrtBezahlt } from '@/lib/buchung/anwesenheit'
import { buche, trageGastEin, type Buchungswunsch } from '@/lib/buchung/buchen'
import { db } from '@/lib/buchung/db'
import { kartenStand, lasseAblaufen } from '@/lib/buchung/karten'
import { korrigiereKarte } from '@/lib/buchung/kaeufe'
import { speichereRegeln } from '@/lib/buchung/regeln'
import { aendereTermin, raeumeAlleFristen, sageAb, storniere } from '@/lib/buchung/stornieren'
import { gleicheTermineAb } from '@/lib/buchung/termine'
import { aufWarteliste, vonWarteliste } from '@/lib/buchung/warteliste'
import { stelleEin, versende } from '@/lib/buchung/warteschlange'
import { abo, inStunden, JETZT, karte, kundin, kurs, mails, produkt, termin } from '../buchung-helfer'

const wunsch = (
  sessionId: string,
  customerId: string,
  tarif: Buchungswunsch['tarif'],
  mehr: Partial<Buchungswunsch> = {}
): Buchungswunsch => ({
  sessionId,
  customerId,
  participantId: null,
  tarif,
  actor: `kunde:${customerId}`,
  stripe: false,
  jetzt: JETZT,
  ...mehr,
})

const fehler = (code: string) => expect.objectContaining({ code })

describe('Buchen', () => {
  it('bucht vor Ort mit Preis aus der Datenbank und stellt eine Bestätigung ein', async () => {
    const [t, k, p] = [await termin(), await kundin(), await produkt('EINZEL', { priceCent: 2000 })]
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))
    expect(booking).toMatchObject({ status: 'BESTAETIGT', tariff: 'VOR_ORT', paymentStatus: 'OFFEN', priceCent: 2000 })
    const [mail] = await mails('bestaetigung')
    expect(mail).toMatchObject({ recipient: k.email, status: 'OFFEN' })
    expect(mail.text).toContain('Kostenlos stornieren kannst du bis')
  })

  it('vergibt den letzten Platz bei gleichzeitigen Anfragen genau einmal', async () => {
    const t = await termin({ capacity: 1 })
    const p = await produkt('EINZEL')
    const leute = await Promise.all(Array.from({ length: 8 }, () => kundin()))
    const ergebnis = await Promise.allSettled(
      leute.map((k) => buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id })))
    )
    expect(ergebnis.filter((e) => e.status === 'fulfilled')).toHaveLength(1)
    for (const e of ergebnis) if (e.status === 'rejected') expect(e.reason).toEqual(fehler('AUSGEBUCHT'))
    expect(await db.booking.count({ where: { status: 'BESTAETIGT' } })).toBe(1)
  })

  it('lässt einen Doppelklick nur eine Buchung ergeben', async () => {
    const [t, k, p] = [await termin(), await kundin(), await produkt('EINZEL')]
    const w = wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id })
    const ergebnis = await Promise.allSettled([buche(w), buche(w), buche(w)])
    expect(ergebnis.filter((e) => e.status === 'fulfilled')).toHaveLength(1)
    expect(await mails('bestaetigung')).toHaveLength(1)
  })

  it('verweigert Doppelbuchungen auch direkt in der Datenbank', async () => {
    const [t, k] = [await termin(), await kundin()]
    const data = { sessionId: t.id, customerId: k.id, status: 'BESTAETIGT', tariff: 'KOSTENLOS' } as const
    await db.booking.create({ data })
    await expect(db.booking.create({ data })).rejects.toMatchObject({ code: 'P2002' })
  })

  it('prüft Frist, Absage und fremde Tarife', async () => {
    const [k, fremd, p] = [await kundin(), await kundin(), await produkt('EINZEL')]
    const vorbei = await termin({ startsAt: inStunden(-1) })
    await expect(buche(wunsch(vorbei.id, k.id, { art: 'VOR_ORT', id: p.id }))).rejects.toEqual(fehler('FRIST_VORBEI'))
    const t = await termin()
    const fremdeKarte = await karte(fremd.id)
    await expect(buche(wunsch(t.id, k.id, { art: 'KARTE', id: fremdeKarte.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
    await expect(buche(wunsch(t.id, k.id, { art: 'ONLINE', id: p.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
    await sageAb({ sessionId: t.id, actor: 'team', jetzt: JETZT })
    await expect(buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))).rejects.toEqual(fehler('ABGESAGT'))
  })

  it('gibt die Schnupperstunde nur einmal her', async () => {
    const [k, p] = [await kundin(), await produkt('SCHNUPPER', { priceCent: 1000 })]
    await buche(wunsch((await termin()).id, k.id, { art: 'VOR_ORT', id: p.id }))
    await expect(buche(wunsch((await termin()).id, k.id, { art: 'VOR_ORT', id: p.id }))).rejects.toEqual(
      fehler('TARIF_UNGUELTIG')
    )
  })

  it('verlangt bei Kinderkursen ein eigenes Kind', async () => {
    const t = await termin({ forChildren: true, area: 'KINDER' })
    const [k, fremd, p] = [await kundin(), await kundin(), await produkt('EINZEL')]
    const kind = (customerId: string) => db.participant.create({ data: { customerId, firstName: 'Mika', birthYear: 2019 } })
    const [eigenes, fremdes] = [await kind(k.id), await kind(fremd.id)]
    const tarif = { art: 'VOR_ORT', id: p.id } as const
    await expect(buche(wunsch(t.id, k.id, tarif))).rejects.toEqual(fehler('KIND_FEHLT'))
    await expect(buche(wunsch(t.id, k.id, tarif, { participantId: fremdes.id }))).rejects.toEqual(fehler('KIND_FEHLT'))
    await buche(wunsch(t.id, k.id, tarif, { participantId: eigenes.id }))
    const zweites = await kind(k.id)
    await buche(wunsch(t.id, k.id, tarif, { participantId: zweites.id }))
    expect(await db.booking.count()).toBe(2)
  })

  it('lässt beim Workshop sich selbst und ein Kind buchen, bei Kursen für Große kein Kind', async () => {
    const [k, w] = [await kundin(), await produkt('EINZEL', { priceCent: 3500, area: 'WORKSHOP' })]
    const kind = await db.participant.create({ data: { customerId: k.id, firstName: 'Mika', birthYear: 2015 } })
    const fremd = await db.participant.create({
      data: { customerId: (await kundin()).id, firstName: 'Kim', birthYear: 2015 },
    })
    const t = await termin({ area: 'WORKSHOP', capacity: 2 })
    const tarif = { art: 'VOR_ORT', id: w.id } as const
    await expect(buche(wunsch(t.id, k.id, tarif, { participantId: fremd.id }))).rejects.toEqual(fehler('KIND_FEHLT'))
    await buche(wunsch(t.id, k.id, tarif))
    await buche(wunsch(t.id, k.id, tarif, { participantId: kind.id }))
    await expect(buche(wunsch(t.id, k.id, tarif))).rejects.toEqual(fehler('SCHON_GEBUCHT'))
    await expect(buche(wunsch(t.id, (await kundin()).id, tarif))).rejects.toEqual(fehler('AUSGEBUCHT'))

    const erwachsene = await termin({ area: 'AKROBATIK' })
    const p = await produkt('EINZEL')
    await expect(
      buche(wunsch(erwachsene.id, k.id, { art: 'VOR_ORT', id: p.id }, { participantId: kind.id }))
    ).rejects.toEqual(fehler('EINGABE'))
  })

  it('bezahlt einen Workshop weder mit einer Karte für alle Kurse noch zum Kurspreis', async () => {
    const [k, t] = [await kundin(), await termin({ area: 'WORKSHOP' })]
    const [c, einzel] = [await karte(k.id, 5), await produkt('EINZEL')]
    await expect(buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
    await expect(buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: einzel.id }))).rejects.toEqual(
      fehler('TARIF_UNGUELTIG')
    )
  })
})

describe('Karten', () => {
  it('legt beim Buchen zurück und entwertet erst bei Anwesenheit', async () => {
    const [k, t] = [await kundin(), await termin({ startsAt: inStunden(30) })]
    const c = await karte(k.id, 5)
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id }))
    expect(await kartenStand(db, c.id)).toEqual({ guthaben: 5, zurueckgelegt: 1, frei: 4 })

    const da = { bookingId: booking.id, anwesenheit: 'ANWESEND', actor: 'trainer', jetzt: inStunden(30) } as const
    await expect(setzeAnwesenheit({ ...da, jetzt: JETZT })).rejects.toEqual(fehler('ZU_FRUEH'))
    await Promise.all([setzeAnwesenheit(da), setzeAnwesenheit(da), setzeAnwesenheit(da)])
    expect(await kartenStand(db, c.id)).toEqual({ guthaben: 4, zurueckgelegt: 0, frei: 4 })
    expect(await db.passEntry.count({ where: { type: 'ENTWERTUNG' } })).toBe(1)

    const { stand } = await setzeAnwesenheit({ ...da, anwesenheit: 'NICHT_ERSCHIENEN' })
    expect(stand).toEqual({ guthaben: 5, zurueckgelegt: 0, frei: 5 })
    await setzeAnwesenheit(da)
    expect((await kartenStand(db, c.id)).guthaben).toBe(4)
    expect(await db.auditEntry.count({ where: { action: 'anwesenheit.korrigiert' } })).toBe(2)
  })

  it('verkauft die letzte Einheit nicht zweimal', async () => {
    const k = await kundin()
    const c = await karte(k.id, 1)
    const termine = await Promise.all([termin(), termin(), termin()])
    const ergebnis = await Promise.allSettled(
      termine.map((t) => buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id })))
    )
    expect(ergebnis.filter((e) => e.status === 'fulfilled')).toHaveLength(1)
    expect(await kartenStand(db, c.id)).toEqual({ guthaben: 1, zurueckgelegt: 1, frei: 0 })
  })

  it('gibt die Einheit beim Stornieren frei, auch nach der Frist', async () => {
    const [k, t] = [await kundin(), await termin({ startsAt: inStunden(5) })]
    const c = await karte(k.id, 2)
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id }))
    const weg = await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: JETZT })
    expect(weg).toMatchObject({ status: 'STORNIERT', lateCancel: true })
    expect((await kartenStand(db, c.id)).frei).toBe(2)
    await expect(
      storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: JETZT })
    ).rejects.toEqual(fehler('NICHT_MOEGLICH'))
  })

  it('gilt nur im eigenen Bereich und bis zum Ablauf', async () => {
    const [k, t] = [await kundin(), await termin({ area: 'AKROBATIK' })]
    const falsch = await karte(k.id, 5, { area: 'CAPOEIRA' })
    const alt = await karte(k.id, 5, { validUntil: inStunden(1) })
    for (const c of [falsch, alt]) {
      await expect(buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
    }
    const ablauf = () => db.$transaction((tx) => lasseAblaufen(tx, alt.id, inStunden(2)))
    expect(await ablauf()).toBe(5)
    expect(await ablauf()).toBe(0)
  })

  it('korrigiert mit Gegenbuchung und nie unter null', async () => {
    const c = await karte((await kundin()).id, 2)
    const k = { passId: c.id, reason: 'Kulanz', actor: 'team' }
    await korrigiereKarte({ ...k, units: 1, key: 'a' })
    await korrigiereKarte({ ...k, units: 1, key: 'a' })
    expect((await kartenStand(db, c.id)).guthaben).toBe(3)
    await expect(korrigiereKarte({ ...k, units: -4, key: 'b' })).rejects.toEqual(fehler('KARTE_LEER'))
    await expect(db.passEntry.deleteMany()).rejects.toThrow(/nur angefuegt/)
    await expect(db.auditEntry.updateMany({ data: { actor: 'x' } })).rejects.toThrow(/nur angefuegt/)
  })
})

describe('Abos', () => {
  it('hält das Monatslimit auch bei gleichzeitigen Buchungen', async () => {
    const k = await kundin()
    const m = await abo(k.id, { bookingsPerMonth: 2 })
    const termine = await Promise.all([24, 48, 72, 96].map((h) => termin({ startsAt: inStunden(h) })))
    const ergebnis = await Promise.allSettled(
      termine.map((t) => buche(wunsch(t.id, k.id, { art: 'ABO', id: m.id })))
    )
    expect(ergebnis.filter((e) => e.status === 'fulfilled')).toHaveLength(2)
    const februar = await termin({ startsAt: inStunden(24 * 25) })
    await buche(wunsch(februar.id, k.id, { art: 'ABO', id: m.id }))
  })

  it('gilt nicht für andere Bereiche, andere Kinder und nach der Kündigung', async () => {
    const k = await kundin()
    const akro = await termin({ area: 'AKROBATIK' })
    const capo = await termin()
    const m = await abo(k.id, { cancelAt: inStunden(48) })
    for (const t of [akro, capo]) {
      await expect(buche(wunsch(t.id, k.id, { art: 'ABO', id: m.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
    }
    await db.membership.update({ where: { id: m.id }, data: { cancelAt: null, status: 'ZAHLUNG_FEHLGESCHLAGEN' } })
    await expect(buche(wunsch(capo.id, k.id, { art: 'ABO', id: m.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
  })
})

describe('Warteliste', () => {
  it('bietet den freien Platz der Reihe nach an und hält ihn frei', async () => {
    const t = await termin({ capacity: 1 })
    const p = await produkt('EINZEL')
    const tarif = { art: 'VOR_ORT', id: p.id } as const
    const [a, b, c, d] = await Promise.all([kundin(), kundin(), kundin(), kundin()])
    const { booking } = await buche(wunsch(t.id, a.id, tarif))
    await aufWarteliste({ sessionId: t.id, customerId: b.id, participantId: null, jetzt: JETZT })
    await aufWarteliste({ sessionId: t.id, customerId: c.id, participantId: null, jetzt: inStunden(0.1) })
    await expect(
      aufWarteliste({ sessionId: t.id, customerId: b.id, participantId: null, jetzt: JETZT })
    ).rejects.toEqual(fehler('SCHON_GEBUCHT'))

    await storniere({ bookingId: booking.id, customerId: a.id, actor: 'a', grund: 'KUNDE', jetzt: JETZT })
    expect((await mails('angebot')).map((m) => m.recipient)).toEqual([b.email])
    await expect(buche(wunsch(t.id, d.id, tarif))).rejects.toEqual(fehler('AUSGEBUCHT'))

    // B lässt die Frist verstreichen, C rückt nach und bucht.
    const spaeter = inStunden(3)
    expect(await raeumeAlleFristen(spaeter)).toBe(1)
    await expect(buche(wunsch(t.id, b.id, tarif, { jetzt: spaeter }))).rejects.toEqual(fehler('AUSGEBUCHT'))
    await buche(wunsch(t.id, c.id, tarif, { jetzt: spaeter }))
    const stand = await db.waitlistEntry.findMany({ orderBy: { createdAt: 'asc' } })
    expect(stand.map((w) => w.status)).toEqual(['ABGELAUFEN', 'ANGENOMMEN'])
    expect(await db.booking.count({ where: { status: 'BESTAETIGT' } })).toBe(1)
  })

  it('gibt den Platz weiter, wenn jemand die Liste verlässt', async () => {
    const t = await termin({ capacity: 1 })
    const [b, c] = [await kundin(), await kundin()]
    await trageGastEin({ sessionId: t.id, name: 'Gast', source: 'TEAM', actor: 'team', jetzt: JETZT })
    const wb = await aufWarteliste({ sessionId: t.id, customerId: b.id, participantId: null, jetzt: JETZT })
    const wc = await aufWarteliste({ sessionId: t.id, customerId: c.id, participantId: null, jetzt: JETZT })
    await aendereTermin({ sessionId: t.id, aenderung: { capacity: 2 }, actor: 'team', jetzt: JETZT })
    await expect(vonWarteliste({ id: wb.id, customerId: c.id, jetzt: JETZT })).rejects.toEqual(fehler('NICHT_GEFUNDEN'))
    await vonWarteliste({ id: wb.id, customerId: b.id, jetzt: JETZT })
    expect((await db.waitlistEntry.findUniqueOrThrow({ where: { id: wc.id } })).status).toBe('ANGEBOTEN')
  })
})

describe('Partnergäste', () => {
  it('teilen sich die Plätze und gelten nie von selbst als eingecheckt', async () => {
    const t = await termin({ capacity: 1, startsAt: inStunden(2) })
    const gast = { sessionId: t.id, name: 'Alex', source: 'URBAN_SPORTS', partnerRef: 'U1', actor: 'team', jetzt: JETZT } as const
    const b = await trageGastEin(gast)
    expect(b).toMatchObject({ partnerStatus: 'AUSSTEHEND', tariff: 'PARTNER' })
    await expect(trageGastEin({ ...gast, partnerRef: 'U2' })).rejects.toEqual(fehler('AUSGEBUCHT'))
    await expect(trageGastEin({ ...gast, ueberbuchen: true })).rejects.toEqual(fehler('SCHON_GEBUCHT'))
    await setzeAnwesenheit({ bookingId: b.id, anwesenheit: 'ANWESEND', actor: 'tr', jetzt: JETZT })
    expect(await db.booking.findUnique({ where: { id: b.id } })).toMatchObject({
      attendance: 'ANWESEND',
      partnerStatus: 'AUSSTEHEND',
    })
    await setzePartnerStatus({ bookingId: b.id, status: 'BILDSCHIRM_GESEHEN', actor: 'tr' })
    await db.booking.update({ where: { id: b.id }, data: { partnerStatus: 'VOM_PARTNER_BESTAETIGT' } })
    await expect(setzePartnerStatus({ bookingId: b.id, status: 'AUSSTEHEND', actor: 'tr' })).rejects.toEqual(
      fehler('NICHT_MOEGLICH')
    )
  })
})

describe('Termine', () => {
  it('gleicht mit dem Wochenplan ab, ohne Buchungen zu verlieren', async () => {
    const c = await kurs({ capacity: 6 })
    await db.courseSlot.create({ data: { courseId: c.id, weekday: 2, startTime: '18:00', endTime: '19:00' } })
    expect((await gleicheTermineAb(JETZT)).angelegt).toBe(8)
    expect(await gleicheTermineAb(JETZT)).toEqual({ angelegt: 0, geaendert: 0, entfernt: 0 })

    const [erster, zweiter] = await db.courseSession.findMany({ orderBy: { startsAt: 'asc' } })
    await trageGastEin({ sessionId: erster.id, name: 'Gast', source: 'TEAM', actor: 'team', jetzt: JETZT })
    const neuerStart = new Date(zweiter.startsAt.getTime() + 3_600_000)
    await aendereTermin({
      sessionId: zweiter.id,
      aenderung: { startsAt: neuerStart, endsAt: new Date(neuerStart.getTime() + 3_600_000) },
      actor: 'team',
      jetzt: JETZT,
    })
    await db.courseOffer.update({ where: { courseId: c.id }, data: { capacity: 9 } })
    expect((await gleicheTermineAb(JETZT)).geaendert).toBe(7)

    await db.courseSlot.updateMany({ data: { weekday: 3 } })
    const lauf = await gleicheTermineAb(JETZT)
    expect(lauf).toMatchObject({ angelegt: 8, entfernt: 6 })
    expect(await db.courseSession.findUnique({ where: { id: erster.id } })).toMatchObject({ status: 'GEPLANT' })
    expect((await db.courseSession.findUniqueOrThrow({ where: { id: zweiter.id } })).startsAt).toEqual(neuerStart)
  })

  it('löst bei einer Absage alles auf und benachrichtigt alle', async () => {
    const tr = await db.trainer.create({ data: { name: 'Robin', email: 'robin@example.org' } })
    const t = await termin({ capacity: 1, trainerId: tr.id, startsAt: inStunden(3) })
    const [k, w] = [await kundin(), await kundin()]
    const c = await karte(k.id, 1)
    await buche(wunsch(t.id, k.id, { art: 'KARTE', id: c.id }))
    await aufWarteliste({ sessionId: t.id, customerId: w.id, participantId: null, jetzt: JETZT })
    await sageAb({ sessionId: t.id, actor: 'team', hinweis: 'Sturm', jetzt: JETZT })
    expect((await kartenStand(db, c.id)).frei).toBe(1)
    expect((await mails('storno')).map((m) => m.recipient).sort()).toEqual([k.email, w.email].sort())
    expect(await mails('trainer-meldung')).toHaveLength(1)
    expect(await mails('angebot')).toHaveLength(0)
  })

  it('erlaubt nach einer Verlegung die kostenlose Absage bis zum Beginn', async () => {
    const [k, p, t] = [await kundin(), await produkt('EINZEL'), await termin({ startsAt: inStunden(40) })]
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))
    await aendereTermin({
      sessionId: t.id,
      aenderung: { startsAt: inStunden(6), endsAt: inStunden(7) },
      actor: 'team',
      jetzt: JETZT,
    })
    expect(await mails('aenderung')).toHaveLength(1)
    const weg = await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: inStunden(5) })
    expect(weg.lateCancel).toBe(false)
  })
})

describe('Rechte in der Logik', () => {
  it('lässt niemanden fremde Buchungen stornieren', async () => {
    const [a, b, p, t] = [await kundin(), await kundin(), await produkt('EINZEL'), await termin()]
    const { booking } = await buche(wunsch(t.id, a.id, { art: 'VOR_ORT', id: p.id }))
    await expect(
      storniere({ bookingId: booking.id, customerId: b.id, actor: 'b', grund: 'KUNDE', jetzt: JETZT })
    ).rejects.toEqual(fehler('NICHT_GEFUNDEN'))
    await expect(storniere({ bookingId: booking.id, actor: 'b', grund: 'KUNDE', jetzt: JETZT })).rejects.toEqual(
      fehler('KEINE_BERECHTIGUNG')
    )
  })

  it('vermerkt Zahlungen vor Ort nur bei passenden Buchungen', async () => {
    const [k, p, t] = [await kundin(), await produkt('EINZEL'), await termin()]
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))
    await setzeVorOrtBezahlt({ bookingId: booking.id, bezahlt: true, actor: 'tr' })
    expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).paymentStatus).toBe('BEZAHLT')
    const gast = await trageGastEin({ sessionId: t.id, name: 'Alex', source: 'WELLPASS', actor: 'team', jetzt: JETZT })
    await expect(setzeVorOrtBezahlt({ bookingId: gast.id, bezahlt: true, actor: 'tr' })).rejects.toEqual(
      fehler('NICHT_MOEGLICH')
    )
  })

  it('schließt die Buchung nach der eingestellten Frist', async () => {
    await speichereRegeln(db, { buchungsschlussMinuten: 120, vorOrtErlaubt: false })
    const [k, p] = [await kundin(), await produkt('EINZEL')]
    const knapp = await termin({ startsAt: inStunden(1) })
    await expect(buche(wunsch(knapp.id, k.id, { art: 'VOR_ORT', id: p.id }))).rejects.toEqual(fehler('FRIST_VORBEI'))
    const t = await termin()
    await expect(buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))).rejects.toEqual(fehler('TARIF_UNGUELTIG'))
  })
})

describe('Versand', () => {
  const mail = { subject: 'S', text: 'T', html: '<p>T</p>' }

  it('schickt jede Mail einmal, auch wenn zwei Läufe sich überschneiden', async () => {
    await stelleEin(db, { key: 'x:1', kind: 'test', an: 'a@example.org', mail, sendAfter: JETZT })
    await stelleEin(db, { key: 'x:1', kind: 'test', an: 'a@example.org', mail, sendAfter: JETZT })
    const gesendet: string[] = []
    const lauf = () =>
      versende({ jetzt: JETZT, pauseMs: 0, sende: async (j) => (gesendet.push(j.id), { id: `re_${j.id}` }) })
    await Promise.all([lauf(), lauf(), lauf()])
    expect(gesendet).toHaveLength(1)
    expect((await mails())[0]).toMatchObject({ status: 'GESENDET', attempts: 1 })
  })

  it('wiederholt mit Abstand und gibt nach sechs Versuchen auf', async () => {
    await stelleEin(db, { key: 'x:2', kind: 'test', an: 'a@example.org', mail, sendAfter: JETZT })
    const lauf = (jetzt: Date) => versende({ jetzt, pauseMs: 0, sende: async () => ({ fehler: 'kaputt' }) })
    await lauf(JETZT)
    expect((await lauf(JETZT)).fehlgeschlagen).toBe(0)
    for (let i = 1; i <= 5; i += 1) await lauf(inStunden(24 * i))
    expect((await mails())[0]).toMatchObject({ status: 'FEHLGESCHLAGEN', attempts: 6, lastError: 'kaputt' })
  })

  it('verwirft Erinnerungen an stornierte Buchungen', async () => {
    const [k, p, t] = [await kundin(), await produkt('EINZEL'), await termin()]
    const { booking } = await buche(wunsch(t.id, k.id, { art: 'VOR_ORT', id: p.id }))
    await stelleEin(db, {
      key: `erinnerung:${booking.id}:${t.startsAt.getTime()}`,
      kind: 'erinnerung',
      an: k.email,
      mail,
      bookingId: booking.id,
      sendAfter: JETZT,
    })
    await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE', jetzt: JETZT })
    await versende({ jetzt: JETZT, pauseMs: 0, sende: async () => ({ id: undefined }) })
    expect((await mails('erinnerung'))[0].status).toBe('VERWORFEN')
  })
})
