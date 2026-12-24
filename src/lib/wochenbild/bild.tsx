import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import {
  MAX_TERMINE_IM_BILD,
  datumsblock,
  detailzeile,
  titelFuerBild,
  zeitraumText,
  type WochenbildTermin,
} from './termine'

/**
 * Das Wochenbild, 1080 x 1920. Passt in den WhatsApp-Kanal und in eine Story.
 *
 * Gezeichnet wird mit ImageResponse aus Next. Das kann nur einen Teil von CSS:
 * Jedes Element mit mehreren Kindern braucht `display: flex`, und WebP kennt es
 * nicht. Das Foto muss deshalb schon als JPEG ankommen.
 */

export const BILD_BREITE = 1080
export const BILD_HOEHE = 1920
export const FOTO_HOEHE = 720

const BLAU = '#016dca'
const GRUND = '#09090b'
const GEDAEMPFT = 'rgba(255,255,255,0.7)'

const ausProjekt = (pfad: string) => path.join(process.cwd(), pfad)
const alsDataUri = (typ: string, inhalt: Buffer) =>
  `data:${typ};base64,${inhalt.toString('base64')}`

/** Je weniger Termine, desto größer. Sonst wirkt eine ruhige Woche leer. */
function groessen(anzahl: number) {
  if (anzahl <= 3) return { titel: 58, detail: 38, tag: 64, titelZeilen: 2 }
  if (anzahl <= 5) return { titel: 46, detail: 32, tag: 52, titelZeilen: 2 }
  return { titel: 36, detail: 27, tag: 42, titelZeilen: 1 }
}

export async function zeichneWochenbild(
  termine: WochenbildTermin[],
  start: string,
  foto: Buffer | null
): Promise<ImageResponse> {
  const [outfit, inter, logo, hintergrund] = await Promise.all([
    readFile(ausProjekt('src/lib/vertraege/fonts/Outfit-Bold.ttf')),
    readFile(ausProjekt('src/lib/vertraege/fonts/Inter-Regular.ttf')),
    readFile(ausProjekt('public/gutscheine/logo-pepe-dome-hell.png')),
    foto ?? readFile(ausProjekt('public/gutscheine/dome-winterabend.jpg')),
  ])

  const sichtbar = termine.slice(0, MAX_TERMINE_IM_BILD)
  const weitere = termine.length - sichtbar.length
  const g = groessen(sichtbar.length)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: GRUND,
          color: 'white',
          fontFamily: 'Inter',
        }}
      >
        <div
          style={{
            display: 'flex',
            position: 'relative',
            flexShrink: 0,
            width: BILD_BREITE,
            height: FOTO_HOEHE,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={alsDataUri('image/jpeg', hintergrund)}
            alt=""
            width={BILD_BREITE}
            height={FOTO_HOEHE}
            style={{ objectFit: 'cover' }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: BILD_BREITE,
              height: FOTO_HOEHE,
              backgroundImage: `linear-gradient(to bottom, rgba(9,9,11,0.55) 0%, rgba(9,9,11,0.05) 45%, ${GRUND} 100%)`,
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={alsDataUri('image/png', logo)}
            alt=""
            width={202}
            height={120}
            style={{ position: 'absolute', top: 64, left: 72 }}
          />
        </div>

        <div
          style={{ display: 'flex', flexDirection: 'column', padding: '0 72px', marginTop: -70 }}
        >
          <div style={{ fontFamily: 'Outfit', fontSize: 84, lineHeight: 1 }}>
            Das läuft im Dome
          </div>
          <div style={{ fontSize: 38, marginTop: 20, color: GEDAEMPFT }}>
            {zeitraumText(start)}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flexGrow: 1,
            justifyContent: 'space-around',
            padding: '28px 72px',
          }}
        >
          {sichtbar.map((termin) => {
            const datum = datumsblock(termin, start)
            const details = detailzeile(termin)
            return (
              <div key={termin.id} style={{ display: 'flex', alignItems: 'center' }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    width: 250,
                    flexShrink: 0,
                    borderLeft: `8px solid ${BLAU}`,
                    paddingLeft: 24,
                  }}
                >
                  <div style={{ fontSize: g.detail, color: GEDAEMPFT }}>{datum.oben}</div>
                  <div style={{ fontFamily: 'Outfit', fontSize: g.tag, lineHeight: 1.1 }}>
                    {datum.unten}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', width: 686 }}>
                  <div
                    style={{
                      display: 'block',
                      fontFamily: 'Outfit',
                      fontSize: g.titel,
                      lineHeight: 1.15,
                      lineClamp: g.titelZeilen,
                    }}
                  >
                    {titelFuerBild(termin)}
                  </div>
                  {details ? (
                    <div style={{ fontSize: g.detail, marginTop: 6, color: GEDAEMPFT }}>
                      {details}
                    </div>
                  ) : null}
                </div>
              </div>
            )
          })}
          {weitere > 0 ? (
            <div style={{ fontSize: 30, color: GEDAEMPFT }}>
              {weitere === 1 ? 'und 1 weiterer Termin' : `und ${weitere} weitere Termine`}
            </div>
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: BLAU,
            padding: '36px 72px',
            fontSize: 34,
          }}
        >
          <div style={{ fontFamily: 'Outfit', fontSize: 42 }}>pepe-dome.de</div>
          <div>Theatron Ostpark, München</div>
        </div>
      </div>
    ),
    {
      width: BILD_BREITE,
      height: BILD_HOEHE,
      fonts: [
        { name: 'Outfit', data: outfit, weight: 400 },
        { name: 'Inter', data: inter, weight: 400 },
      ],
    }
  )
}
