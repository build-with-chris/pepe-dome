/**
 * Texte der drei Gutschein-Mails: Bestellbestätigung mit Bankdaten, Meldung
 * ans Team und die Mail mit dem fertigen Gutschein.
 *
 * Reine Funktionen ohne Versand. Verschickt wird in den Routen über Resend.
 */

import type { Konto } from './konto'
import { datumKurz, euro } from './pakete'

export interface MailBestellung {
  number: string
  tickets: number
  priceCent: number
  buyerName: string
  buyerEmail: string
  locale: string
  recipientName?: string | null
  greeting?: string | null
  giverName?: string | null
  validUntil?: Date | string | null
}

export interface Mail {
  subject: string
  text: string
  html: string
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Absätze als schlichte HTML-Mail. Zeilen, die als Paar kommen, werden zur Tabelle. */
type Block = string | [string, string][]

function html(titel: string, bloecke: Block[]): string {
  const inhalt = bloecke
    .map((block) =>
      typeof block === 'string'
        ? `<p style="margin:0 0 16px">${escapeHtml(block)}</p>`
        : `<table style="border-collapse:collapse;margin:0 0 16px">${block
            .map(
              ([links, rechts]) =>
                `<tr><td style="padding:4px 16px 4px 0;color:#666;vertical-align:top">${escapeHtml(links)}</td><td style="padding:4px 0"><strong>${escapeHtml(rechts)}</strong></td></tr>`
            )
            .join('')}</table>`
    )
    .join('\n')

  return `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#111;line-height:1.5">
<h2 style="margin:0 0 16px;color:#016dca">${escapeHtml(titel)}</h2>
${inhalt}
</div>`
}

function text(bloecke: Block[]): string {
  return bloecke
    .map((block) =>
      typeof block === 'string'
        ? block
        : block.map(([links, rechts]) => `${links}: ${rechts}`).join('\n')
    )
    .join('\n\n')
}

const mail = (subject: string, titel: string, bloecke: Block[]): Mail => ({
  subject,
  text: text(bloecke),
  html: html(titel, bloecke),
})

/** An die Käufer:innen direkt nach der Bestellung: Was ist zu überweisen, wohin. */
export function bestellMail(b: MailBestellung, konto: Konto): Mail {
  const en = b.locale === 'en'
  const betrag = euro(b.priceCent, en ? 'en' : 'de')

  if (en) {
    return mail(`Your voucher order ${b.number}`, 'Thank you for your order', [
      `Hi ${b.buyerName},`,
      `you ordered a voucher for ${b.tickets} tickets at the Pepe Dome. Please transfer ${betrag} to this account:`,
      [
        ['Account holder', konto.inhaber],
        ['IBAN', konto.iban],
        ['Amount', betrag],
        ['Reference', b.number],
      ],
      'Please use the reference exactly as shown. It is how we match your payment to your order.',
      'As soon as your payment has arrived, we will send the voucher as a PDF to this address.',
      'Questions? Just reply to this email.',
      'Your Pepe Dome team',
    ])
  }

  return mail(`Deine Gutschein-Bestellung ${b.number}`, 'Danke für deine Bestellung', [
    `Hallo ${b.buyerName},`,
    `du hast einen Gutschein für ${b.tickets} Tickets im Pepe Dome bestellt. Bitte überweise ${betrag} auf dieses Konto:`,
    [
      ['Kontoinhaber', konto.inhaber],
      ['IBAN', konto.iban],
      ['Betrag', betrag],
      ['Verwendungszweck', b.number],
    ],
    'Bitte gib den Verwendungszweck genau so an. Darüber ordnen wir deine Zahlung der Bestellung zu.',
    'Sobald das Geld bei uns eingegangen ist, schicken wir dir den Gutschein als PDF an diese Adresse.',
    'Fragen? Antworte einfach auf diese Mail.',
    'Dein Pepe Dome Team',
  ])
}

/** Ans Team: Es gibt eine neue Bestellung, auf diese Zahlung ist zu achten. */
export function teamMail(b: MailBestellung, adminUrl: string): Mail {
  const betrag = euro(b.priceCent)
  const widmung: [string, string][] = [
    ['Für', b.recipientName ?? ''],
    ['Gruß', b.greeting ?? ''],
    ['Von', b.giverName ?? ''],
  ].filter((zeile): zeile is [string, string] => zeile[1] !== '')

  return mail(
    `Neue Gutschein-Bestellung ${b.number}: ${b.tickets} Tickets, ${betrag}`,
    'Neue Gutschein-Bestellung',
    [
      [
        ['Nummer', b.number],
        ['Paket', `${b.tickets} Tickets`],
        ['Betrag', betrag],
        ['Name', b.buyerName],
        ['E-Mail', b.buyerEmail],
        ...widmung,
      ],
      `Die Käuferin oder der Käufer hat die Bankdaten per Mail bekommen. Kommt eine Überweisung mit dem Verwendungszweck ${b.number} an, im Admin "Zahlung eingegangen" klicken. Der Gutschein geht dann automatisch raus.`,
      adminUrl,
    ]
  )
}

/** An die Käufer:innen nach Zahlungseingang, das PDF hängt an. */
export function gutscheinMail(b: MailBestellung): Mail {
  const en = b.locale === 'en'
  const bis = b.validUntil ? datumKurz(b.validUntil) : ''

  if (en) {
    return mail('Your Pepe Dome voucher', 'Your voucher is here', [
      `Hi ${b.buyerName},`,
      `your payment has arrived. Attached is your voucher for ${b.tickets} tickets as a PDF.`,
      `To redeem it, show the voucher at the box office in the Pepe Dome, printed or on your phone. It can be exchanged for ${b.tickets} tickets for any show.`,
      [
        ['Voucher no.', b.number],
        ['Valid until', bis],
      ],
      'Have a great evening!',
      'Your Pepe Dome team',
    ])
  }

  return mail('Dein Gutschein für den Pepe Dome', 'Dein Gutschein ist da', [
    `Hallo ${b.buyerName},`,
    `deine Zahlung ist bei uns eingegangen. Im Anhang findest du den Gutschein für ${b.tickets} Tickets als PDF.`,
    `Zum Einlösen zeigt ihr den Gutschein an der Abendkasse im Pepe Dome vor, ausgedruckt oder auf dem Handy. Dort gibt es dafür ${b.tickets} Tickets für eine Show eurer Wahl.`,
    [
      ['Gutschein-Nr.', b.number],
      ['Gültig bis', bis],
    ],
    'Viel Freude damit!',
    'Dein Pepe Dome Team',
  ])
}
