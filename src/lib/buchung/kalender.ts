/** Termin als ICS-Datei für Apple Kalender, Google und Outlook. */

const stempel = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
const esc = (s: string) => s.replace(/[\\;,]/g, (z) => `\\${z}`).replace(/\r?\n/g, '\\n')

export function alsKalender(o: { id: string; titel: string; von: Date; bis: Date; jetzt?: Date }): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pepe Dome//Kursbuchung//DE',
    'BEGIN:VEVENT',
    `UID:${o.id}@pepe-dome.de`,
    `DTSTAMP:${stempel(o.jetzt ?? new Date())}`,
    `DTSTART:${stempel(o.von)}`,
    `DTEND:${stempel(o.bis)}`,
    `SUMMARY:${esc(o.titel)}`,
    `LOCATION:${esc('Pepe Dome, Ostpark München')}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
