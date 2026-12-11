/**
 * Zeichnet einen Ticket-Gutschein als PDF zum Verschenken.
 *
 * A4 hoch, das Winterfoto vom Dome füllt die ganze Seite. Oben im Himmel
 * stehen Logo und der Schriftzug, unten im Schnee die Widmung und die
 * Gutscheinnummer. Die Aufteilung folgt dem bisherigen Wertgutschein des Dome.
 *
 * Inter und Outfit sind dieselben Dateien wie bei den Verträgen
 * (src/lib/vertraege/fonts/). Die Schreibschrift Mrs Saint Delafield liegt mit
 * ihrem Lizenztext unter fonts/ (SIL Open Font License). Sie wird nur für das
 * Wort „Gutschein“ benutzt: Namen stehen in Outfit, weil der Schreibschrift
 * Zeichen aus vielen Sprachen fehlen.
 *
 * Schriften, Foto und Logo werden zur Laufzeit von der Platte gelesen und
 * müssen für jede Route, die diese Datei nutzt, in `outputFileTracingIncludes`
 * (next.config.ts) stehen.
 *
 * Läuft nur auf dem Server.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  Defs,
  Document,
  Font,
  Image,
  LinearGradient,
  Page,
  Rect,
  Stop,
  StyleSheet,
  Svg,
  Text,
  View,
  renderToBuffer,
} from '@react-pdf/renderer'
import { MAX_GRUSS, MAX_NAME, datumKurz } from './pakete'

export interface GutscheinDaten {
  /** Wie viele Tickets der Gutschein wert ist, etwa 2 oder 4. */
  tickets: number
  /** Nummer, unter der das Team den Gutschein an der Abendkasse wiederfindet. */
  nummer: string
  /** Name der beschenkten Person. Leer lässt die Zeile weg. */
  fuer?: string
  /** Persönlicher Gruß. Leer lässt den Absatz weg. */
  gruss?: string
  /** Wer schenkt. Leer lässt die Zeile weg. */
  von?: string
  /** Letzter Tag, an dem der Gutschein gilt. Reines Datum, Mitternacht UTC. */
  gueltigBis: Date
}

const WEISS = '#FFFFFF'
/** Helleres Blau als das Logo-Blau, damit es auf dem Nachthimmel lesbar bleibt. */
const BLAU_HELL = '#7CC0FF'
const NACHT = '#040A1C'

const SCHRIFT = 'Inter'
const SCHRIFT_TITEL = 'Outfit'
const SCHRIFT_HAND = 'Mrs Saint Delafield'
const ordner = (...teile: string[]) => path.join(process.cwd(), ...teile)
const schriftdatei = (name: string) => ordner('src', 'lib', 'vertraege', 'fonts', name)

Font.register({
  family: SCHRIFT,
  fonts: [
    { src: schriftdatei('Inter-Regular.ttf') },
    { src: schriftdatei('Inter-Bold.ttf'), fontWeight: 'bold' },
  ],
})
Font.register({
  family: SCHRIFT_TITEL,
  fonts: [{ src: schriftdatei('Outfit-Bold.ttf'), fontWeight: 'bold' }],
})
Font.register({
  family: SCHRIFT_HAND,
  src: ordner('src', 'lib', 'gutscheine', 'fonts', 'MrsSaintDelafield-Regular.ttf'),
})
Font.registerHyphenationCallback((wort) => [wort])

/** A4 hoch in Punkt. */
const BREITE = 595.28
const HOEHE = 841.89

/** Maße der Bilddateien unter public/gutscheine/, an den Dateien ausgelesen. */
const FOTO = { breite: 1333, hoehe: 2000 }
const LOGO = { breite: 739, hoehe: 439 }

/**
 * Das Foto ist schmaler als A4. Es wird auf Seitenbreite gezogen und ist dann
 * höher als die Seite. Es rutscht ein Stück nach oben: Oben fällt nur Himmel
 * weg, und unten bleibt mehr Schnee für Widmung und Nummer.
 */
const FOTO_HOEHE = BREITE * (FOTO.hoehe / FOTO.breite)
const FOTO_NACH_OBEN = 34
/** Ab hier liegt im Foto nur noch Schnee: Platz für Widmung und Nummer. */
const SCHNEE_AB = 590
const LOGO_BREITE = 128

const s = StyleSheet.create({
  seite: { fontFamily: SCHRIFT, color: WEISS, backgroundColor: NACHT },
  // Ein Rahmen in Seitengröße, der abschneidet: Das Foto ist höher als die
  // Seite und würde sonst auf eine zweite Seite umbrechen.
  rahmen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  foto: {
    position: 'absolute',
    top: -FOTO_NACH_OBEN,
    left: 0,
    width: BREITE,
    height: FOTO_HOEHE,
  },
  schleier: { position: 'absolute', top: 0, left: 0 },

  oben: { position: 'absolute', top: 34, left: 0, width: BREITE, alignItems: 'center' },
  logo: { width: LOGO_BREITE, height: LOGO_BREITE * (LOGO.hoehe / LOGO.breite) },
  hand: { fontFamily: SCHRIFT_HAND, fontSize: 152, lineHeight: 1, marginTop: 0 },
  wofuer: { fontFamily: SCHRIFT_TITEL, fontWeight: 'bold', fontSize: 13, marginTop: 0 },
  anzahl: {
    fontFamily: SCHRIFT_TITEL,
    fontWeight: 'bold',
    fontSize: 34,
    letterSpacing: 7,
    // Der Buchstabenabstand hängt auch am letzten Zeichen. Ohne Ausgleich
    // säße die Zeile sichtbar links von der Mitte.
    marginLeft: 7,
    marginTop: 4,
  },

  unten: {
    position: 'absolute',
    top: SCHNEE_AB,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 70,
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mitte: { alignItems: 'center' },
  marke: { fontSize: 8.5, fontWeight: 'bold', letterSpacing: 2.4, color: BLAU_HELL },
  name: {
    fontFamily: SCHRIFT_TITEL,
    fontWeight: 'bold',
    fontSize: 27,
    lineHeight: 1.15,
    marginTop: 3,
    textAlign: 'center',
  },
  gruss: { fontSize: 11, lineHeight: 1.5, marginTop: 8, textAlign: 'center', maxWidth: 380 },
  von: { fontSize: 11, marginTop: 7, opacity: 0.8 },

  nummer: {
    fontFamily: SCHRIFT_TITEL,
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 2,
    marginTop: 3,
  },
  hinweis: { fontSize: 9, lineHeight: 1.45, marginTop: 7, textAlign: 'center', opacity: 0.85 },

  ort: { fontSize: 7.5, letterSpacing: 2.2, marginLeft: 2.2, opacity: 0.85 },
})

/**
 * Dunkelt das Foto oben leicht und unten kräftig ab, damit weiße Schrift auch
 * auf dem hellen Schnee lesbar bleibt. Die Mitte mit Dome und Zelt bleibt frei.
 */
function Schleier() {
  return (
    <Svg style={s.schleier} width={BREITE} height={HOEHE} viewBox={`0 0 ${BREITE} ${HOEHE}`}>
      <Defs>
        <LinearGradient id="schleier" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={NACHT} stopOpacity={0.45} />
          <Stop offset="0.3" stopColor={NACHT} stopOpacity={0.1} />
          <Stop offset="0.62" stopColor={NACHT} stopOpacity={0} />
          <Stop offset="0.74" stopColor={NACHT} stopOpacity={0.6} />
          <Stop offset="1" stopColor={NACHT} stopOpacity={0.88} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={BREITE} height={HOEHE} fill="url(#schleier)" />
    </Svg>
  )
}

interface Bilder {
  foto: Buffer
  logo: Buffer
}

function Gutschein({ daten, bilder }: { daten: GutscheinDaten; bilder: Bilder }) {
  const fuer = daten.fuer?.trim().slice(0, MAX_NAME)
  const von = daten.von?.trim().slice(0, MAX_NAME)
  const gruss = daten.gruss?.trim().slice(0, MAX_GRUSS)
  const hatWidmung = Boolean(fuer || gruss || von)

  return (
    <Document title={`Pepe Dome Gutschein für ${daten.tickets} Tickets`} author="Pepe Dome">
      <Page size={[BREITE, HOEHE]} style={s.seite}>
        <View style={s.rahmen} wrap={false}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF-Bild, kein HTML */}
          <Image src={bilder.foto} style={s.foto} />
          <Schleier />
        </View>

        <View style={s.oben}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF-Bild, kein HTML */}
          <Image src={bilder.logo} style={s.logo} />
          <Text style={s.hand}>Gutschein</Text>
          <Text style={s.wofuer}>für</Text>
          <Text style={s.anzahl}>{daten.tickets} TICKETS</Text>
        </View>

        <View style={s.unten}>
          {hatWidmung ? (
            <View style={s.mitte}>
              {fuer ? <Text style={s.marke}>FÜR</Text> : null}
              {fuer ? <Text style={s.name}>{fuer}</Text> : null}
              {gruss ? <Text style={s.gruss}>{gruss}</Text> : null}
              {von ? <Text style={s.von}>Von {von}</Text> : null}
            </View>
          ) : (
            <View />
          )}

          <View style={s.mitte}>
            <Text style={s.marke}>GUTSCHEIN-NR.</Text>
            <Text style={s.nummer}>{daten.nummer}</Text>
            <Text style={s.hinweis}>
              An der Abendkasse im Pepe Dome gegen {daten.tickets} Tickets für eine Show eurer
              Wahl eintauschen.{'\n'}Gültig bis {datumKurz(daten.gueltigBis)}.
            </Text>
          </View>

          <View style={s.mitte}>
            <Text style={s.ort}>PEPE DOME MÜNCHEN · AMPHITHEATER OSTPARK · PEPE-DOME.DE</Text>
          </View>
        </View>
      </Page>
    </Document>
  )
}

/** Was die Tabelle `voucher_orders` zum Zeichnen beiträgt. */
export interface GutscheinZeile {
  number: string
  tickets: number
  recipientName: string | null
  greeting: string | null
  giverName: string | null
  validUntil: Date | null
}

export function gutscheinDaten(zeile: GutscheinZeile): GutscheinDaten {
  if (!zeile.validUntil) {
    throw new Error(`Gutschein ${zeile.number} hat kein Ablaufdatum, ist also nicht bezahlt.`)
  }
  return {
    tickets: zeile.tickets,
    nummer: zeile.number,
    fuer: zeile.recipientName ?? undefined,
    gruss: zeile.greeting ?? undefined,
    von: zeile.giverName ?? undefined,
    gueltigBis: zeile.validUntil,
  }
}

export const pdfDateiname = (nummer: string) => `Pepe-Dome-Gutschein-${nummer}.pdf`

export async function renderGutscheinPdf(daten: GutscheinDaten): Promise<Buffer> {
  const [foto, logo] = await Promise.all([
    readFile(ordner('public', 'gutscheine', 'dome-winterabend.jpg')),
    readFile(ordner('public', 'gutscheine', 'logo-pepe-dome-hell.png')),
  ])
  return renderToBuffer(<Gutschein daten={daten} bilder={{ foto, logo }} />)
}
