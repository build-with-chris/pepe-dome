/**
 * Texte aller Buchungsmails. Reine Funktionen, eingestellt und verschickt wird
 * in warteschlange.ts.
 *
 * Das sind Mails zum Vertrag, kein Newsletter: kein Abmeldelink, keine Werbung,
 * und eine Buchung meldet niemanden zum Newsletter an.
 */

import { kursRegeln, widerrufKartenUndAbos } from './rechtstexte'
import { datumText, terminText } from './zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { TRAEGERVEREIN } from '@/lib/traegerverein'

export interface Mail {
  subject: string
  text: string
  html: string
}

/** Absatz, Tabelle aus Paaren, Knopf, Zwischentitel, Liste, Anmeldecode oder Nebensatz. */
type Block =
  | string
  | [string, string][]
  | { link: string; label: string }
  | { titel: string }
  | { punkte: string[]; nummeriert?: boolean }
  | { code: string }
  | { klein: string }

export function basisUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3004').replace(/\/$/, '')
}

export const kontoUrl = (locale: string) => `${basisUrl()}/${locale === 'en' ? 'en' : 'de'}/konto`
/** Kündigen und widerrufen ohne Anmeldung. */
export const vertragUrl = (locale: string) => `${basisUrl()}/${locale === 'en' ? 'en' : 'de'}/vertrag`
export const widerrufUrl = (locale: string) => `${vertragUrl(locale)}?art=widerruf`
const agbUrl = (locale: string) => `${basisUrl()}/${locale === 'en' ? 'en' : 'de'}/agb`
const kursplanUrl = (locale: string) => `${basisUrl()}/${locale === 'en' ? 'en' : 'de'}/kursplan`
export const terminUrl = (locale: string, sessionId: string) =>
  `${basisUrl()}/${locale === 'en' ? 'en' : 'de'}/kursplan?termin=${sessionId}`

const ZEICHEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (s: string) => s.replace(/[&<>"']/g, (z) => ZEICHEN[z])

function blockHtml(block: Block): string {
  if (typeof block === 'string') return `<p style="margin:0 0 16px">${esc(block)}</p>`
  if (Array.isArray(block)) {
    const zeilen = block
      .map(
        ([links, rechts]) =>
          `<tr><td style="padding:8px 16px 8px 0;border-bottom:1px solid #e6e8eb;color:#5b6470;vertical-align:top">${esc(links)}</td><td style="padding:8px 0;border-bottom:1px solid #e6e8eb;color:#111;font-weight:600">${esc(rechts)}</td></tr>`
      )
      .join('')
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #e6e8eb;margin:0 0 24px">${zeilen}</table>`
  }
  if ('titel' in block) return `<h2 style="margin:28px 0 12px;font-size:16px;line-height:1.4;color:#111">${esc(block.titel)}</h2>`
  if ('punkte' in block) {
    const art = block.nummeriert ? 'ol' : 'ul'
    const punkte = block.punkte.map((p) => `<li style="margin:0 0 8px">${esc(p)}</li>`).join('')
    return `<${art} style="margin:0 0 16px;padding-left:20px">${punkte}</${art}>`
  }
  // Ein Stück Text ohne Leerzeichen, damit sich der Code mit einem Tipp kopieren lässt.
  if ('code' in block)
    return `<p style="margin:0 0 24px;padding:20px 12px;border-radius:12px;background:#f0f6fc;color:#111;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:8px">${esc(block.code)}</p>`
  if ('klein' in block) return `<p style="margin:0 0 8px;color:#5b6470;font-size:14px">${esc(block.klein)}</p>`
  return `<p style="margin:0 0 24px"><a href="${esc(block.link)}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:#016dca;color:#fff;font-weight:600;text-decoration:none">${esc(block.label)}</a></p>`
}

function blockText(block: Block): string {
  if (typeof block === 'string') return block
  if (Array.isArray(block)) return block.map(([l, r]) => `${l}: ${r}`).join('\n')
  if ('titel' in block) return block.titel.toUpperCase()
  if ('code' in block) return block.code
  if ('klein' in block) return block.klein
  if ('punkte' in block) return block.punkte.map((p, i) => `${block.nummeriert ? `${i + 1}.` : '*'} ${p}`).join('\n')
  return `${block.label}: ${block.link}`
}

/**
 * Gemeinsamer Rahmen: Logo auf Schwarz wie auf der Website, Inhalt auf Weiß,
 * unten Absender mit Anschrift. Tabellen, weil Outlook nichts anderes kann.
 * Ohne Bilder bleibt der Name als Alternativtext stehen.
 */
function rahmen(titel: string, inhalt: string, locale: string, vorschau: string): string {
  const en = locale === 'en'
  const seite = `${basisUrl()}/${en ? 'en' : 'de'}`
  const fuss = 'color:#5b6470;text-decoration:underline'
  return `<!DOCTYPE html>
<html lang="${en ? 'en' : 'de'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(titel)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6">
<div style="display:none;max-height:0;overflow:hidden">${esc(vorschau)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">
<tr><td align="center" style="padding:22px;background:#000;border-radius:16px 16px 0 0"><a href="${esc(seite)}" style="color:#fff;font-size:15px;line-height:24px;font-weight:700;text-decoration:none"><img src="${esc(basisUrl())}/images/pepe-dome-logo-light.png" width="84" height="50" alt="Pepe Dome" style="display:block;border:0"></a></td></tr>
<tr><td style="padding:32px 28px 24px;background:#fff;border-radius:0 0 16px 16px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#111">${esc(titel)}</h1>
${inhalt}
</td></tr>
<tr><td align="center" style="padding:20px 16px;color:#5b6470;font-size:13px;line-height:1.6">
Pepe Dome, Ostpark München<br>
${esc(TRAEGERVEREIN.name)}, ${esc(TRAEGERVEREIN.anschrift.slice(0, 2).join(', '))}<br>
<a href="mailto:info@pepe-dome.de" style="${fuss}">info@pepe-dome.de</a> &nbsp; <a href="${esc(seite)}/impressum" style="${fuss}">${en ? 'Legal notice' : 'Impressum'}</a> &nbsp; <a href="${esc(seite)}/datenschutz" style="${fuss}">${en ? 'Privacy policy' : 'Datenschutz'}</a>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`
}

export function baueMail(
  subject: string,
  titel: string,
  bloecke: Block[],
  o: { locale?: string; vorschau?: string } = {}
): Mail {
  const absatz = bloecke.find((b): b is string => typeof b === 'string' && !b.startsWith('Hallo') && !b.startsWith('Hi '))
  return {
    subject,
    text: bloecke.map(blockText).join('\n\n'),
    html: rahmen(titel, bloecke.map(blockHtml).join('\n'), o.locale ?? 'de', o.vorschau ?? absatz ?? titel),
  }
}

export interface MailTermin {
  id: string
  startsAt: Date
  kurs: string
  trainer?: string | null
}

export interface MailPerson {
  name: string
  locale: string
  /** Vorname des Kindes, wenn für ein Kind gebucht wurde. */
  kind?: string | null
}

const ORT = 'Pepe Dome, Ostpark München'

function eckdaten(p: MailPerson, t: MailTermin): [string, string][] {
  const en = p.locale === 'en'
  const zeilen: [string, string][] = [
    [en ? 'Class' : 'Kurs', t.kurs],
    [en ? 'When' : 'Wann', terminText(t.startsAt, p.locale)],
    [en ? 'Where' : 'Wo', ORT],
  ]
  if (t.trainer) zeilen.push([en ? 'Coach' : 'Trainer:in', t.trainer])
  if (p.kind) zeilen.push([en ? 'For' : 'Für', p.kind])
  return zeilen
}

const anrede = (p: MailPerson) => (p.locale === 'en' ? `Hi ${p.name},` : `Hallo ${p.name},`)
const gruss = (p: MailPerson) => (p.locale === 'en' ? 'Your Pepe Dome team' : 'Dein Pepe Dome Team')
const zumKonto = (p: MailPerson): Block => ({
  link: kontoUrl(p.locale),
  label: p.locale === 'en' ? 'Manage booking' : 'Buchung verwalten',
})

/** Kursregeln im Wortlaut, damit sie dauerhaft im Postfach liegen. */
function regelBloecke(p: MailPerson, stornoStunden: number): Block[] {
  const en = p.locale === 'en'
  return [
    { titel: en ? 'Our class rules (terms, section 8a)' : 'Unsere Kursregeln (AGB, Abschnitt 8a)' },
    ...(en ? ['The binding version of our terms is in German.'] : []),
    { punkte: kursRegeln(stornoStunden), nummeriert: true },
    en ? `Full terms and conditions: ${agbUrl(p.locale)}` : `Die vollständigen AGB: ${agbUrl(p.locale)}`,
  ]
}

/** Dazu die Widerrufsbelehrung, für Karten und Abos ohne festen Termin. */
function rechtBloecke(p: MailPerson, stornoStunden: number): Block[] {
  const en = p.locale === 'en'
  return [
    ...regelBloecke(p, stornoStunden),
    { titel: en ? 'Right of withdrawal' : 'Widerrufsbelehrung' },
    en
      ? 'You asked us when ordering to start before the 14-day withdrawal period ends.'
      : 'Du hast beim Bestellen verlangt, dass wir schon vor Ablauf der 14-tägigen Widerrufsfrist beginnen.',
    ...widerrufKartenUndAbos(widerrufUrl(p.locale)).flatMap((a): Block[] => [
      { titel: a.titel },
      ...a.absaetze,
      ...(a.liste ? [{ punkte: a.liste }] : []),
    ]),
  ]
}

export function codeMail(code: string, locale: string): Mail {
  return locale === 'en'
    ? baueMail(
        `${code} is your Pepe Dome sign-in code`,
        'Your sign-in code',
        [
          'You want to sign in to the class booking at pepe-dome.de. Enter this code there:',
          { code },
          { klein: 'The code is valid for one hour. We never ask you for it by phone or email.' },
          { klein: 'Not you? Then you do not need to do anything. Nobody can sign in without the code.' },
        ],
        { locale, vorschau: 'Valid for one hour. Enter it on the booking page.' }
      )
    : baueMail(
        `${code} ist dein Anmeldecode für den Pepe Dome`,
        'Dein Anmeldecode',
        [
          'Du möchtest dich bei der Kursbuchung auf pepe-dome.de anmelden. Gib dort diesen Code ein:',
          { code },
          { klein: 'Der Code gilt eine Stunde. Wir fragen dich nie am Telefon oder per Mail danach.' },
          { klein: 'Du warst das nicht? Dann musst du nichts tun. Ohne den Code kann sich niemand anmelden.' },
        ],
        { vorschau: 'Gilt eine Stunde. Gib ihn auf der Buchungsseite ein.' }
      )
}

export function bestaetigungsMail(
  p: MailPerson,
  t: MailTermin,
  o: {
    bezahlung: string
    stornoBis: Date | null
    /** Gesetzt, wenn der einzelne Kurs etwas kostet. Dann stehen die Regeln mit in der Mail. */
    stornoStunden?: number
  }
): Mail {
  const en = p.locale === 'en'
  const tabelle = [...eckdaten(p, t), [en ? 'Payment' : 'Bezahlung', o.bezahlung] as [string, string]]
  const frist = o.stornoBis
    ? en
      ? `You can cancel free of charge until ${terminText(o.stornoBis, 'en')}.`
      : `Kostenlos stornieren kannst du bis ${terminText(o.stornoBis)}.`
    : en
      ? 'The free cancellation period for this class has already passed.'
      : 'Die Frist für eine kostenlose Stornierung ist bei diesem Termin schon vorbei.'
  return baueMail(
    en ? `Booked: ${t.kurs}, ${terminText(t.startsAt, 'en')}` : `Gebucht: ${t.kurs}, ${terminText(t.startsAt)}`,
    en ? 'Your spot is booked' : 'Dein Platz ist gebucht',
    [anrede(p), en ? 'we have booked this class for you:' : 'wir haben diesen Termin für dich gebucht:', tabelle, frist, zumKonto(p), gruss(p), ...(o.stornoStunden === undefined
      ? []
      : [
          ...regelBloecke(p, o.stornoStunden),
          en
            ? 'This class takes place on a fixed date, so there is no right of withdrawal.'
            : 'Dieser Kurs findet an einem festen Termin statt. Deshalb gibt es dafür kein Widerrufsrecht.',
        ])],
    p
  )
}

export type StornoGrund = 'KUNDE' | 'TEAM' | 'ABSAGE' | 'ABO_ENDE'

export function stornoMail(
  p: MailPerson,
  t: MailTermin,
  o: { grund: StornoGrund; folge: string | null; hinweis?: string | null }
): Mail {
  const en = p.locale === 'en'
  const satz: Record<StornoGrund, [string, string]> = {
    KUNDE: ['du hast diesen Termin storniert:', 'you cancelled this class:'],
    TEAM: ['wir haben diese Buchung storniert:', 'we cancelled this booking:'],
    ABSAGE: ['dieser Termin fällt leider aus:', 'unfortunately this class will not take place:'],
    ABO_ENDE: [
      'dein Abo endet vor diesem Termin, deshalb haben wir die Buchung gelöst:',
      'your membership ends before this class, so we released the booking:',
    ],
  }
  const absage = o.grund === 'ABSAGE'
  const titel = absage ? (en ? 'Class cancelled' : 'Kurs fällt aus') : en ? 'Booking cancelled' : 'Buchung storniert'
  return baueMail(`${titel}: ${t.kurs}, ${terminText(t.startsAt, p.locale)}`, titel, [
    anrede(p),
    satz[o.grund][en ? 1 : 0],
    eckdaten(p, t),
    ...(o.hinweis ? [o.hinweis] : []),
    ...(o.folge ? [o.folge] : []),
    ...(absage ? [{ link: kursplanUrl(p.locale), label: en ? 'Find another class' : 'Ersatztermin suchen' }] : []),
    gruss(p),
  ], p)
}

export function erinnerungsMail(p: MailPerson, t: MailTermin): Mail {
  const en = p.locale === 'en'
  return baueMail(
    en ? `Reminder: ${t.kurs}, ${terminText(t.startsAt, 'en')}` : `Erinnerung: ${t.kurs}, ${terminText(t.startsAt)}`,
    en ? 'See you soon' : 'Bis bald im Dome',
    [
      anrede(p),
      en ? 'a short reminder of your class:' : 'kurze Erinnerung an deinen Kurs:',
      eckdaten(p, t),
      en
        ? 'Can’t make it? Please cancel in your account so someone else can have the spot.'
        : 'Du kannst doch nicht? Sag bitte im Konto ab, dann kann jemand anderes den Platz haben.',
      zumKonto(p),
      gruss(p),
    ],
    p
  )
}

export function aenderungsMail(p: MailPerson, t: MailTermin, alterBeginn: Date | null): Mail {
  const en = p.locale === 'en'
  return baueMail(
    en ? `Changed: ${t.kurs}, ${terminText(t.startsAt, 'en')}` : `Geändert: ${t.kurs}, ${terminText(t.startsAt)}`,
    en ? 'Your class has changed' : 'Dein Termin hat sich geändert',
    [
      anrede(p),
      alterBeginn
        ? en
          ? `your class has moved. It was planned for ${terminText(alterBeginn, 'en')}.`
          : `dein Kurs wurde verlegt. Geplant war ${terminText(alterBeginn)}.`
        : en
          ? 'someone else is taking over this class:'
          : 'diesen Termin übernimmt eine Vertretung:',
      eckdaten(p, t),
      ...(alterBeginn
        ? [
            en
              ? 'If the new time does not suit you, you can cancel free of charge until the class starts.'
              : 'Passt dir die neue Zeit nicht, kannst du bis Kursbeginn kostenlos stornieren.',
          ]
        : []),
      zumKonto(p),
      gruss(p),
    ],
    p
  )
}

export function angebotsMail(p: MailPerson, t: MailTermin, bis: Date): Mail {
  const en = p.locale === 'en'
  return baueMail(
    en ? `A spot is free: ${t.kurs}` : `Ein Platz ist frei: ${t.kurs}`,
    en ? 'A spot is free for you' : 'Ein Platz ist frei für dich',
    [
      anrede(p),
      en ? 'you are on the waiting list for this class:' : 'du stehst für diesen Termin auf der Warteliste:',
      eckdaten(p, t),
      en
        ? `We are holding the spot for you until ${terminText(bis, 'en')}. After that it goes to the next person.`
        : `Wir halten dir den Platz bis ${terminText(bis)} frei. Danach geht er an die nächste Person.`,
      { link: terminUrl(p.locale, t.id), label: en ? 'Book now' : 'Jetzt buchen' },
      gruss(p),
    ],
    p
  )
}

export function wartelistenMail(p: MailPerson, t: MailTermin): Mail {
  const en = p.locale === 'en'
  return baueMail(
    en ? `Waiting list: ${t.kurs}` : `Warteliste: ${t.kurs}`,
    en ? 'You are on the waiting list' : 'Du stehst auf der Warteliste',
    [
      anrede(p),
      en
        ? 'we will email you as soon as a spot becomes free. Nothing is booked yet and you pay nothing.'
        : 'wir schreiben dir, sobald ein Platz frei wird. Gebucht ist noch nichts, und es kostet dich nichts.',
      eckdaten(p, t),
      gruss(p),
    ],
    p
  )
}

export function kaufMail(
  p: MailPerson,
  o: { name: string; betragCent: number; einheiten?: number | null; gueltigBis?: Date | null; stornoStunden: number }
): Mail {
  const en = p.locale === 'en'
  const zeilen: [string, string][] = [
    [en ? 'Item' : 'Gekauft', o.name],
    [en ? 'Price' : 'Preis', euro(o.betragCent, en ? 'en' : 'de')],
  ]
  if (o.einheiten) zeilen.push([en ? 'Credits' : 'Einheiten', String(o.einheiten)])
  if (o.gueltigBis) zeilen.push([en ? 'Valid until' : 'Gültig bis', datumText(o.gueltigBis, p.locale)])
  return baueMail(en ? `Your purchase: ${o.name}` : `Dein Kauf: ${o.name}`, en ? 'Thank you' : 'Danke für deinen Kauf', [
    anrede(p),
    en ? 'your payment has arrived.' : 'deine Zahlung ist angekommen.',
    zeilen,
    ...(o.einheiten
      ? [
          en
            ? 'One credit is used per class, and only once you have actually been there.'
            : 'Pro Kurs wird eine Einheit entwertet, und zwar erst, wenn du wirklich da warst.',
        ]
      : []),
    { link: kontoUrl(p.locale), label: en ? 'Open account' : 'Zum Konto' },
    gruss(p),
    ...rechtBloecke(p, o.stornoStunden),
  ], p)
}

export function erstattungsMail(p: MailPerson, o: { name: string; betragCent: number; zuSpaet: boolean }): Mail {
  const en = p.locale === 'en'
  const betrag = euro(o.betragCent, en ? 'en' : 'de')
  return baueMail(en ? `Refund: ${o.name}` : `Erstattung: ${o.name}`, en ? 'Your refund' : 'Deine Erstattung', [
    anrede(p),
    ...(o.zuSpaet
      ? [
          en
            ? 'your payment arrived after the reserved spot had expired, and the class is now full.'
            : 'deine Zahlung kam an, als die Reservierung schon abgelaufen war, und der Kurs ist inzwischen voll.',
        ]
      : []),
    en
      ? `We are sending ${betrag} back to the payment method you used. This can take a few days.`
      : `Wir überweisen dir ${betrag} auf dem Weg zurück, auf dem du bezahlt hast. Das kann ein paar Tage dauern.`,
    gruss(p),
  ], p)
}

export interface MailAbo {
  name: string
  priceCent: number
  /** Buchungen im Monat, null = ohne Begrenzung. */
  bookingsPerMonth: number | null
  startedAt: Date
  minTermEnd: Date | null
}

/** Was vereinbart ist und wie man kündigt. Die Mail bleibt als Nachweis beim Kunden. */
function aboBedingungen(p: MailPerson, abo: MailAbo): Block[] {
  const en = p.locale === 'en'
  const preis = euro(abo.priceCent, en ? 'en' : 'de')
  const n = abo.bookingsPerMonth
  const mindestens = abo.minTermEnd ? datumText(abo.minTermEnd, p.locale) : null
  const zeilen: [string, string][] = [
    [en ? 'Price' : 'Preis', en ? `${preis} per month, paid in advance` : `${preis} im Monat, im Voraus`],
    [
      en ? 'Bookings' : 'Buchungen',
      n === null ? (en ? 'unlimited' : 'ohne Begrenzung') : en ? `${n} per month` : `${n} im Monat`,
    ],
    [en ? 'Start' : 'Beginn', datumText(abo.startedAt, p.locale)],
    [en ? 'Minimum term' : 'Mindestlaufzeit', mindestens ? `${en ? 'until' : 'bis'} ${mindestens}` : en ? 'none' : 'keine'],
  ]
  if (p.kind) zeilen.unshift([en ? 'For' : 'Für', p.kind])
  const fruehestens = mindestens ? (en ? `, at the earliest on ${mindestens}` : `, frühestens zum ${mindestens}`) : ''
  return [
    zeilen,
    en
      ? `The membership renews every month until you cancel. You can cancel at any time to the end of a paid month${fruehestens}.`
      : `Das Abo verlängert sich jeden Monat, bis du kündigst. Du kannst jederzeit zum Ende eines bezahlten Monats kündigen${fruehestens}.`,
    en
      ? `You can cancel in your account, or without signing in here: ${vertragUrl(p.locale)}`
      : `Kündigen kannst du im Konto oder ohne Anmeldung hier: ${vertragUrl(p.locale)}`,
  ]
}

export function aboMail(
  p: MailPerson,
  o: { art: 'START' | 'ZAHLUNG_FEHLT' | 'KUENDIGUNG' | 'ENDE'; abo: MailAbo; endet?: Date | null; stornoStunden: number }
): Mail {
  const en = p.locale === 'en'
  const { name } = o.abo
  const ende = o.endet ? datumText(o.endet, p.locale) : ''
  const texte = {
    START: en
      ? [`Your membership: ${name}`, 'your membership is active. This is what we agreed:']
      : [`Dein Abo: ${name}`, 'dein Abo läuft. Das ist vereinbart:'],
    ZAHLUNG_FEHLT: en
      ? [`Payment failed: ${name}`, 'we could not collect the payment for your membership. Please check your payment method in your account. Until then you cannot book new classes with it.']
      : [`Zahlung fehlgeschlagen: ${name}`, 'wir konnten den Beitrag für dein Abo nicht einziehen. Bitte prüfe deine Zahlungsart im Konto. Bis dahin kannst du damit keine neuen Kurse buchen.'],
    KUENDIGUNG: en
      ? [`Cancellation confirmed: ${name}`, `we have received your cancellation. Your membership ends on ${ende}.`]
      : [`Kündigung bestätigt: ${name}`, `wir haben deine Kündigung erhalten. Dein Abo endet am ${ende}.`],
    ENDE: en
      ? [`Membership ended: ${name}`, 'your membership has ended. No further payments will be collected.']
      : [`Abo beendet: ${name}`, 'dein Abo ist beendet. Es wird nichts mehr abgebucht.'],
  }[o.art]
  return baueMail(texte[0], texte[0], [
    anrede(p),
    texte[1],
    ...(o.art === 'START' ? aboBedingungen(p, o.abo) : []),
    { link: kontoUrl(p.locale), label: en ? 'Open account' : 'Zum Konto' },
    gruss(p),
    ...(o.art === 'START' ? rechtBloecke(p, o.stornoStunden) : []),
  ], p)
}

export function karteMail(p: MailPerson, o: { art: 'WENIG' | 'ABLAUF'; name: string; frei: number; gueltigBis: Date }): Mail {
  const en = p.locale === 'en'
  const bis = datumText(o.gueltigBis, p.locale)
  return baueMail(
    o.art === 'WENIG'
      ? en ? `Your pass is running low: ${o.name}` : `Deine Karte geht zu Ende: ${o.name}`
      : en ? `Your pass expires soon: ${o.name}` : `Deine Karte läuft bald ab: ${o.name}`,
    o.name,
    [
      anrede(p),
      en ? `you have ${o.frei} free credits left. The pass is valid until ${bis}.` : `auf deiner Karte sind noch ${o.frei} Einheiten frei. Sie gilt bis ${bis}.`,
      { link: kontoUrl(p.locale), label: en ? 'Open account' : 'Zum Konto' },
      gruss(p),
    ],
    p
  )
}

/** Übersicht für Trainer:innen. Nur Namen, keine Kontaktdaten. */
export function trainerMail(name: string, t: MailTermin, teilnehmende: string[], plaetze: number): Mail {
  return baueMail(`${t.kurs}, ${terminText(t.startsAt)}: ${teilnehmende.length} von ${plaetze}`, 'Dein nächster Kurs', [
    `Hallo ${name},`,
    [
      ['Kurs', t.kurs],
      ['Wann', terminText(t.startsAt)],
      ['Angemeldet', `${teilnehmende.length} von ${plaetze}`],
    ],
    teilnehmende.length > 0 ? teilnehmende.join(', ') : 'Bisher ist niemand angemeldet.',
    { link: `${basisUrl()}/trainer/${t.id}`, label: 'Teilnehmerliste öffnen' },
  ])
}

export function trainerMeldung(name: string, t: MailTermin, satz: string): Mail {
  return baueMail(`${t.kurs}, ${terminText(t.startsAt)}`, t.kurs, [
    `Hallo ${name},`,
    satz,
    [['Wann', terminText(t.startsAt)]],
    { link: `${basisUrl()}/trainer/${t.id}`, label: 'Teilnehmerliste öffnen' },
  ])
}

/** Was Trainer:innen selbst ändern oder absagen, erfährt das Team. */
export function teamMeldung(t: MailTermin, satz: string, zeilen: [string, string][] = []): Mail {
  return baueMail(`${t.kurs}, ${terminText(t.startsAt)}: ${satz}`, t.kurs, [
    satz,
    [['Wann', terminText(t.startsAt)], ...zeilen],
    { link: `${basisUrl()}/trainer/${t.id}`, label: 'Termin öffnen' },
  ])
}

/** Freie Nachricht zu einem Termin. Der Text bleibt, wie er ist, nur der Rahmen folgt der Sprache. */
export function nachrichtMail(p: MailPerson, t: MailTermin, o: { von: string; text: string }): Mail {
  const en = p.locale === 'en'
  return baueMail(
    en ? `Message about ${t.kurs}, ${terminText(t.startsAt, 'en')}` : `Nachricht zu ${t.kurs}, ${terminText(t.startsAt)}`,
    en ? 'A message about your class' : 'Nachricht zu deinem Kurs',
    [
      anrede(p),
      en ? `${o.von} has a message for you:` : `${o.von} schreibt dir:`,
      ...o.text
        .split('\n')
        .map((zeile) => zeile.trim())
        .filter(Boolean),
      eckdaten(p, t),
      zumKonto(p),
      {
        klein: en
          ? 'If you reply, your answer goes to the Pepe Dome team.'
          : 'Wenn du antwortest, geht deine Mail an das Team vom Pepe Dome.',
      },
    ],
    { locale: p.locale, vorschau: o.text.slice(0, 120) }
  )
}

export function vertragsMail(
  o: {
    art: string
    name: string
    email: string
    vertrag: string
    zum: string
    grund: string
    eingang: Date
    /** Wann welches Abo endet. Leer, wenn es keins zu dieser Adresse gibt. */
    enden?: { abo: string; am: Date }[]
    hinweis?: string | null
  }
): Mail {
  return baueMail(`Eingang bestätigt: ${o.art}`, `${o.art} eingegangen`, [
    `Hallo ${o.name},`,
    'wir haben deine Erklärung erhalten:',
    [
      ['Art', o.art],
      ['Vertrag', o.vertrag],
      ['Name', o.name],
      ['E-Mail', o.email],
      ['Zum', o.zum],
      ...(o.grund ? ([['Grund', o.grund]] as [string, string][]) : []),
      ['Eingegangen', terminText(o.eingang)],
    ],
    ...(o.enden ?? []).map((e) => `Dein Abo „${e.abo}“ endet am ${datumText(e.am)}. Danach wird nichts mehr abgebucht.`),
    ...(o.hinweis ? [o.hinweis] : []),
    'Wir melden uns, sobald wir sie bearbeitet haben. Bitte hebe diese Mail als Nachweis auf.',
    'Dein Pepe Dome Team',
  ])
}
