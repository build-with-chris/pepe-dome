/**
 * JSON-LD Structured Data Components for SEO
 * Implements schema.org markup for Organization, Event, Article
 *
 * Die Blöcke gehen durch jsonLdScriptContent statt durch JSON.stringify.
 * Titel, Beschreibungen und Orte kommen aus der Redaktion; ohne die Escapes
 * beendet ein `</script>` in einem dieser Felder das Skript-Tag und alles
 * dahinter läuft als JavaScript im Browser jedes Besuchers.
 */

import { jsonLdScriptContent } from '@/lib/json-ld'
import { metaDescription } from '@/lib/seo'
import { getSiteContent } from '@/lib/data'
import { isFreeEntry } from '@/lib/event-price'
import type { Kursprogramm } from '@/lib/course-types'
import type { Locale } from '@/i18n/config'

const BASE_URL = 'https://www.pepe-dome.de'

type OrganizationLdProps = {
  name?: string
  description?: string
  url?: string
  logo?: string
  email?: string
  address?: {
    streetAddress?: string
    addressLocality?: string
    addressRegion?: string
    postalCode?: string
    addressCountry?: string
  }
}

/**
 * Zwei Typen zugleich: PerformingArtsTheater und EntertainmentBusiness.
 *
 * Hier stand bisher nur PerformingArtsTheater, mit dem Kommentar, das sei ein
 * LocalBusiness-Subtyp. Ist es nicht: In schema.org hängt PerformingArtsTheater
 * unter Place > CivicStructure, also weder unter Organization noch unter
 * LocalBusiness. Google las den Block deshalb nicht als lokalen Betrieb, und
 * `email`, `areaServed` und `knowsAbout` waren für den Typ gar nicht definiert.
 * EntertainmentBusiness ist ein LocalBusiness und damit Organization und Place
 * zugleich. Mit beiden Typen bleibt die Angabe „Bühne" erhalten, und der Ort
 * zählt für die lokale Suche als Betrieb.
 *
 * Für den lokalen Suchindex ("Zirkus München", Karten-Panel, Knowledge Panel)
 * zählen die Felder, die eine Suchmaschine nicht erraten kann:
 *
 *   address     Vorher stand hier "Ostpark" ohne Hausnummer und die PLZ 81671.
 *               Die echte Anschrift liegt in src/data/content.json und lautet
 *               Albert-Schweitzer-Straße 62, 81735. Eine unvollständige oder
 *               falsche Adresse verhindert genau das, wofür das Schema da ist:
 *               dass Google den Ort auf der Karte findet.
 *   telephone   Erzeugt den Anruf-Button in der mobilen Suche.
 *   sameAs      Verknüpft die Seite mit den Social-Profilen. Stand vorher als
 *               leeres Array da, was denselben Effekt hat wie weglassen.
 *   image       Ohne Bild kein Bild im Ergebnis-Panel.
 *   hasMap      Verlinkt den Kartenausschnitt.
 *   geo         Koordinaten der Anschrift (OpenStreetMap-Geocode von
 *               Albert-Schweitzer-Straße 62, 81735 München). Setzt den Kartenpin
 *               exakt; falsche Koordinaten wären schlechter als keine, deshalb
 *               stammen sie aus einem Geocode der echten Adresse, nicht geschätzt.
 *   openingHoursSpecification  Die Werktags-Öffnungszeiten aus getSiteContent().
 *               Das Wochenende ist „Nach Veranstaltungsplan" und lässt sich nicht
 *               schema-konform ausdrücken — es bleibt deshalb weg.
 *   knowsAbout  Die Sparten, nach denen Leute suchen. KI-Suchen beantworten
 *               „Zirkus in München" oder „Akrobatik in München" aus solchen
 *               Angaben, wenn sie eine Liste von Orten zusammenstellen.
 *   maximumAttendeeCapacity  170 Sitzplätze, aus der Ausstattung in content.json.
 *   @id         Fester Bezeichner, auf den Events und WebSite verweisen. So
 *               erkennt eine Suchmaschine, dass Veranstalter, Herausgeber und
 *               Ort ein und derselbe Pepe Dome sind.
 *
 * Die Werte kommen aus getSiteContent(), damit Adresse und Telefonnummer nicht
 * an zwei Orten gepflegt werden müssen.
 */

/** GeoCoordinates des Domes — Geocode der Anschrift via OpenStreetMap/Nominatim. */
const GEO_COORDINATES = { latitude: 48.107266, longitude: 11.644669 } as const

/** Bezeichner des Pepe Dome als Organisation, siehe @id oben. */
export const ORGANIZATION_ID = `${BASE_URL}/#organization`

/** Sitzplätze laut Ausstattung (content.json, about.specs.capacity). */
const MAXIMUM_ATTENDEE_CAPACITY = 170

/** Die Sparten des Hauses, deutsch wie die Hauptsprache der Seite. */
const KNOWS_ABOUT = [
  'Zeitgenössischer Zirkus',
  'Artistik',
  'Akrobatik',
  'Luftakrobatik',
  'Varieté',
]

/**
 * Baut aus einem Freitext wie „12:00 - 21:00" eine OpeningHoursSpecification für
 * Mo–Fr. Passt der Text nicht ins Muster, gibt es lieber keine Angabe als eine
 * falsche — dann greift die schema-Auslassung.
 */
function weekdayOpeningHours(weekdays?: string): Record<string, unknown> | null {
  if (!weekdays) return null
  const match = weekdays.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/)
  if (!match) return null
  return {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: match[1],
    closes: match[2],
  }
}
export function OrganizationJsonLd({
  name,
  description,
  url = BASE_URL,
  logo = `${BASE_URL}/PepeDome%20Logo%20ausgeschnitten.png`,
  email,
  address,
}: OrganizationLdProps = {}) {
  const site = getSiteContent()

  const socialProfiles = Object.values(site.social ?? {}).filter(
    (profile): profile is string => typeof profile === 'string' && profile.length > 0
  )

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['PerformingArtsTheater', 'EntertainmentBusiness'],
    '@id': ORGANIZATION_ID,
    name: name ?? site.name,
    alternateName: 'PEPE Dome',
    description: description ?? site.description,
    url,
    logo,
    email: email ?? site.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: address?.streetAddress ?? site.address?.street,
      addressLocality: address?.addressLocality ?? site.address?.city,
      addressRegion: address?.addressRegion ?? 'Bayern',
      postalCode: address?.postalCode ?? site.address?.zip,
      addressCountry: address?.addressCountry ?? 'DE',
    },
    hasMap:
      'https://www.google.com/maps/search/?api=1&query=Pepe+Dome+Theatron+im+Ostpark+M%C3%BCnchen',
    image: [`${BASE_URL}/og-image.png`, `${BASE_URL}/images/Aufbau/dome-outdoor-hero.webp`],
    areaServed: { '@type': 'City', name: 'München' },
    geo: { '@type': 'GeoCoordinates', ...GEO_COORDINATES },
    knowsAbout: KNOWS_ABOUT,
    maximumAttendeeCapacity: MAXIMUM_ATTENDEE_CAPACITY,
  }

  const openingHours = weekdayOpeningHours(site.hours?.weekdays)
  if (openingHours) data.openingHoursSpecification = openingHours
  if (site.phone) data.telephone = site.phone
  if (socialProfiles.length > 0) data.sameAs = socialProfiles

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

/**
 * ItemList für Listenseiten.
 *
 * Ohne das sieht eine Suchmaschine auf /events oder /news nur eine Seite mit
 * viel Text. Mit der Liste erkennt sie, dass es sich um eine geordnete Menge
 * einzelner Einträge handelt, und kann sie als Karussell oder als
 * Sitelinks-Block ausspielen statt nur den Seitentitel.
 *
 * `url` zeigt jeweils auf die Detailseite. Absichtlich keine Inhalte doppeln:
 * Beschreibung, Datum und Preis stehen im Event- bzw. Article-Schema der
 * Detailseite, und zwei Quellen für dieselbe Angabe laufen früher oder später
 * auseinander.
 */
export function ItemListJsonLd({
  name,
  items,
}: {
  name: string
  items: Array<{ name: string; url: string }>
}) {
  if (items.length === 0) return null

  const data = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: `${BASE_URL}${item.url}`,
    })),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

/**
 * ImageGallery für die Galerieseite.
 *
 * Damit kann Google die Seite als Bildsammlung erkennen und die Einzelbilder in
 * die Bildersuche aufnehmen, statt nur den Seitentext zu lesen. Die Bildersuche
 * ist für eine Venue der Kanal, über den Leute "wie sieht das da aus" klären.
 */
export function ImageGalleryJsonLd({
  name,
  description,
  url,
  images,
}: {
  name: string
  description: string
  url: string
  images: Array<{ src: string; alt: string; caption?: string; width: number; height: number }>
}) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ImageGallery',
    name,
    description,
    url: `${BASE_URL}${url}`,
    numberOfItems: images.length,
    associatedMedia: images.map((image) => ({
      '@type': 'ImageObject',
      contentUrl: `${BASE_URL}${image.src}`,
      url: `${BASE_URL}${image.src}`,
      name: image.alt,
      description: image.caption ?? image.alt,
      width: image.width,
      height: image.height,
    })),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

// ----- Berlin time helpers -------------------------------------------------
// Das DB-Schema speichert `date` als `timestamp without time zone` und `time`
// als separates Text-Feld ("20:00", "19:00 Uhr", "14"). Ohne explizite Zeitzone
// landet das beim Crawl als UTC-Mitternacht in Google — also völlig falsch.
// Wir kombinieren beides hier zu einem ISO-String mit korrektem Berlin-Offset.

// Robuster Parser für das freitextige `time`-Feld (siehe feed-ics für Doku).
function parseTime(time: string | null | undefined): { hh: string; mi: string } {
  if (!time) return { hh: '20', mi: '00' }

  const colonMatch = time.match(/(\d{1,2}):(\d{1,2})/)
  if (colonMatch) {
    const h = parseInt(colonMatch[1], 10)
    const m = parseInt(colonMatch[2], 10)
    if (!isNaN(h) && !isNaN(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return { hh: String(h).padStart(2, '0'), mi: String(m).padStart(2, '0') }
    }
  }

  const hourMatch = time.match(/(?<!\d)(\d{1,2})(?!\d)/)
  if (hourMatch) {
    const h = parseInt(hourMatch[1], 10)
    if (!isNaN(h) && h >= 0 && h <= 23) {
      return { hh: String(h).padStart(2, '0'), mi: '00' }
    }
  }

  return { hh: '20', mi: '00' }
}

// DST-bewusster Berlin-Offset für ein Datum (CET +01:00 / CEST +02:00).
// Trick: um 12:00 UTC ist man in Berlin nie in einer Übergangsstunde,
// also liefert Intl.DateTimeFormat eindeutig den richtigen Offset.
function berlinOffsetFor(year: number, month: number, day: number): string {
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    timeZoneName: 'longOffset',
  })
  const tzName =
    fmt.formatToParts(noonUtc).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+01:00'
  return tzName.replace('GMT', '') || '+01:00'
}

// Kombiniert date + time → "2026-05-14T20:00:00+02:00".
function toBerlinIso(date: string | Date, time: string | null | undefined): string {
  const dateStr = typeof date === 'string' ? date : date.toISOString()
  const datePart = dateStr.split('T')[0]
  const [yStr, mStr, dStr] = datePart.split('-')
  const y = parseInt(yStr)
  const m = parseInt(mStr)
  const d = parseInt(dStr)
  const { hh, mi } = parseTime(time)
  const offset = berlinOffsetFor(y, m, d)
  return `${datePart}T${hh}:${mi}:00${offset}`
}

// Addiert Stunden zu einem Berlin-ISO-String (für End-Date-Default).
function plusHoursIso(berlinIso: string, hours: number): string {
  const dt = new Date(berlinIso)
  dt.setUTCHours(dt.getUTCHours() + hours)
  const y = dt.getUTCFullYear()
  const mo = dt.getUTCMonth() + 1
  const d = dt.getUTCDate()
  const offset = berlinOffsetFor(y, mo, d)
  const offsetMin =
    (parseInt(offset.slice(1, 3)) * 60 + parseInt(offset.slice(4))) *
    (offset.startsWith('-') ? -1 : 1)
  const localMs = dt.getTime() + offsetMin * 60_000
  const local = new Date(localMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:00${offset}`
  )
}

type EventLdProps = {
  name: string
  description: string
  startDate: string | Date
  endDate?: string | Date | null
  // Freitextiges Uhrzeit-Feld aus der DB ("20:00", "19:00 Uhr", "14"). Wird mit
  // startDate kombiniert, damit Google die echte Veranstaltungszeit sieht
  // statt UTC-Mitternacht.
  time?: string | null
  // Endzeit ("22:00"). Ohne sie muss der Endzeitpunkt geschätzt werden, siehe unten.
  endTime?: string | null
  location?: string
  image?: string | null
  url: string
  price?: string | null
  ticketUrl?: string | null
  soldOut?: boolean
  category?: string
  // Sprache der Seite, für die lesbare Kategorie in `about`.
  lang?: Locale
}

/**
 * Lesbare Kategorie statt Enum-Wert.
 *
 * Vorher stand in `about` der rohe Datenbankwert, also „SHOW" oder
 * „OPEN_TRAINING". Für eine Suchmaschine oder einen KI-Crawler ist das kein
 * Thema, sondern ein Bezeichner aus unserem Code. Unbekannte Werte fallen weg.
 */
const CATEGORY_LABELS: Record<Locale, Record<string, string>> = {
  de: {
    SHOW: 'Show',
    PREMIERE: 'Premiere',
    FESTIVAL: 'Festival',
    WORKSHOP: 'Workshop',
    OPEN_TRAINING: 'Offenes Training',
    KINDERTRAINING: 'Kindertraining',
    BUSINESS: 'Business-Event',
    OPEN_AIR: 'Open Air',
    EVENT: 'Veranstaltung',
  },
  en: {
    SHOW: 'Show',
    PREMIERE: 'Premiere',
    FESTIVAL: 'Festival',
    WORKSHOP: 'Workshop',
    OPEN_TRAINING: 'Open training',
    KINDERTRAINING: "Children's training",
    BUSINESS: 'Business event',
    OPEN_AIR: 'Open air',
    EVENT: 'Event',
  },
}

export function EventJsonLd({
  name,
  description,
  startDate,
  endDate,
  time,
  endTime,
  location = 'Pepe Dome, Ostpark, München',
  image,
  url,
  price,
  ticketUrl,
  soldOut = false,
  category,
  lang = 'de',
}: EventLdProps) {
  const site = getSiteContent()
  const startIso = toBerlinIso(startDate, time)

  // End-Sanity: gleiche Logik wie in den Edge Functions (feed-ics, feed-jsonld).
  // Wenn end fehlt oder <= start, defaulten wir auf Start + 2h. So vermeiden
  // wir Zero-Duration-Events, die Google als "ungültig" markiert.
  //
  // Mit gepflegter Endzeit ist das keine Schätzung mehr: sie gilt für den
  // Enddatum-Tag, bei eintägigen Events also für den Starttag.
  let endIso: string
  const endClock = endTime || time
  if (endDate) {
    const candidate = toBerlinIso(endDate, endClock)
    endIso = new Date(candidate) <= new Date(startIso) ? plusHoursIso(startIso, 2) : candidate
  } else if (endTime) {
    const candidate = toBerlinIso(startDate, endTime)
    // Endzeit vor Startzeit heißt: es geht über Mitternacht.
    endIso = new Date(candidate) <= new Date(startIso) ? plusHoursIso(candidate, 24) : candidate
  } else {
    endIso = plusHoursIso(startIso, 2)
  }

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name,
    description: metaDescription(description, 300),
    startDate: startIso,
    endDate: endIso,
    // Straße und PLZ aus getSiteContent(), wie im Organization-Schema. Nur mit
    // Ort und Land kann Google das Event nicht sicher auf der Karte verorten.
    location: {
      '@type': 'Place',
      name: location,
      address: {
        '@type': 'PostalAddress',
        streetAddress: site.address?.street,
        addressLocality: site.address?.city ?? 'München',
        addressRegion: 'Bayern',
        postalCode: site.address?.zip,
        addressCountry: 'DE',
      },
      geo: { '@type': 'GeoCoordinates', ...GEO_COORDINATES },
    },
    url: `${BASE_URL}${url}`,
    organizer: {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: 'Pepe Dome',
      url: BASE_URL,
    },
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  }

  if (image) data.image = image
  const categoryLabel = category ? CATEGORY_LABELS[lang][category] : undefined
  if (categoryLabel) data.about = { '@type': 'Thing', name: categoryLabel }

  if (price) {
    // price ist ein freier Text ("ab 22 €", "20 bis 35 €", "Eintritt frei"). Wir
    // versuchen die niedrigste Zahl rauszuziehen für Googles `price`, behalten
    // den Original-Text aber als description, damit "ab" / "Spendenbasis" nicht
    // verloren geht.
    //
    // Der Gratis-Fall läuft über isFreeEntry() statt über einen Stringvergleich:
    // sonst meldet ein Event mit price "Kostenlos" gar keinen Preis an Google
    // (kein Treffer im Zahlen-Match), und ein kostenloses Event ohne `price: 0`
    // fällt aus den Event-Rich-Results heraus.
    const priceNumber = isFreeEntry(price)
      ? '0'
      : (price.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.') ?? '')

    data.offers = {
      '@type': 'Offer',
      ...(priceNumber && { price: priceNumber, priceCurrency: 'EUR' }),
      description: price,
      availability: soldOut ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
      url: ticketUrl || `${BASE_URL}${url}`,
    }
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

type ArticleLdProps = {
  headline: string
  description: string
  author: string
  datePublished: string
  image?: string | null
  url: string
  tags?: string[]
}

export function ArticleJsonLd({
  headline,
  description,
  author,
  datePublished,
  image,
  url,
  tags,
}: ArticleLdProps) {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description: description.slice(0, 300),
    author: {
      '@type': 'Person',
      name: author,
    },
    datePublished,
    publisher: {
      '@type': 'Organization',
      name: 'Pepe Dome',
      logo: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/PepeDome%20Logo%20ausgeschnitten.png`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${BASE_URL}${url}`,
    },
  }

  // Bilder aus public/ stehen als Pfad in der DB, Google braucht die volle Adresse
  if (image) data.image = new URL(image, BASE_URL).href
  if (tags && tags.length > 0) data.keywords = tags.join(', ')

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

/**
 * WebSite als eigenes Objekt.
 *
 * Suchmaschinen und KI-Crawler behandeln „die Organisation" und „die Website"
 * als zwei verschiedene Dinge. Ohne WebSite-Knoten fehlt die Klammer, die Name,
 * Sprachen und Herausgeber der Domain benennt. Bewusst keine SearchAction: es
 * gibt keine seiteninterne Suche, und eine erfundene Such-URL würde ins Leere
 * zeigen.
 */
export function WebSiteJsonLd() {
  const site = getSiteContent()

  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: BASE_URL,
    inLanguage: ['de', 'en'],
    publisher: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: site.name, url: BASE_URL },
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

// Wochentag (1 = Montag … 7 = Sonntag, ISO-8601) auf den schema.org-Tagesnamen.
// Index 0 bleibt leer, damit der Wochentag direkt als Index dient.
const SCHEMA_WEEKDAYS = [
  '', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
] as const

/**
 * Course-JSON-LD für das Kursprogramm.
 *
 * Die Kursdaten (Trainer, Wochentermine, Buchungslink) liegen in der Datenbank,
 * tauchten aber bisher in keinem strukturierten Datum auf — eine Suchmaschine
 * sah nur eine Seite mit einem Wochenraster. Als Course versteht sie jedes
 * Angebot als eigenständiges Kursformat mit Zeitplan und Anbieter.
 *
 * Ein `@graph` bündelt alle Kurse in ein Script. Bewusst kein `price`: in den
 * Kursdaten steht kein Preis, und ein erfundener wäre schlechter als keiner.
 * `inLanguage: 'de'`, weil die Kurstexte nur auf Deutsch gepflegt sind.
 */
export function CoursesJsonLd({ programm }: { programm: Kursprogramm }) {
  if (programm.kurse.length === 0) return null

  const site = getSiteContent()
  const address = {
    '@type': 'PostalAddress',
    streetAddress: site.address?.street,
    addressLocality: site.address?.city,
    addressRegion: 'Bayern',
    postalCode: site.address?.zip,
    addressCountry: 'DE',
  }

  const courses = programm.kurse.map((kurs) => {
    const image = kurs.bilder[0]?.url
    const courseSchedule = kurs.slots
      .filter((slot) => SCHEMA_WEEKDAYS[slot.weekday])
      .map((slot) => ({
        '@type': 'Schedule',
        repeatFrequency: 'P1W',
        byDay: SCHEMA_WEEKDAYS[slot.weekday],
        startTime: slot.startTime,
        endTime: slot.endTime,
      }))

    const instance: Record<string, unknown> = {
      '@type': 'CourseInstance',
      courseMode: 'onsite',
      location: { '@type': 'Place', name: site.name, address },
    }
    if (kurs.trainer) instance.instructor = { '@type': 'Person', name: kurs.trainer }
    if (courseSchedule.length > 0) instance.courseSchedule = courseSchedule

    const course: Record<string, unknown> = {
      '@type': 'Course',
      name: kurs.title,
      description: kurs.description,
      inLanguage: 'de',
      provider: { '@type': 'Organization', name: site.name, url: BASE_URL },
      hasCourseInstance: instance,
    }
    if (image) course.image = image.startsWith('http') ? image : `${BASE_URL}${image}`
    if (kurs.bookingUrl) {
      course.offers = {
        '@type': 'Offer',
        url: kurs.bookingUrl,
        availability: 'https://schema.org/InStock',
        category: 'Kurs',
      }
    }
    return course
  })

  const data = { '@context': 'https://schema.org', '@graph': courses }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}

type BreadcrumbItem = { name: string; url: string }

export function BreadcrumbJsonLd({ items }: { items: BreadcrumbItem[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${BASE_URL}${item.url}`,
    })),
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScriptContent(data) }}
    />
  )
}
