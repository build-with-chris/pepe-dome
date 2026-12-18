/**
 * Hinweis auf Artist Webdesign als Ersteller der Website.
 * Gleiche Komponente wie in den anderen Artist-Webdesign-Projekten, damit der
 * Hinweis überall gleich aussieht. Die Schriftfarbe kommt vom Elternelement.
 */
type Props = { onDark?: boolean; lang?: 'de' | 'en' }

export default function SiteCredit({ onDark = false, lang = 'de' }: Props) {
  const en = lang === 'en'
  return (
    <p style={{ display: 'flex', alignItems: 'center', gap: '0.6em', margin: 0, fontSize: '0.8rem', lineHeight: 1.4 }}>
      {/* Reines Schmuckbild, der Name steht direkt daneben: leerer Alt-Text. */}
      <img
        src={onDark ? '/logos/artist-webdesign-mark-light.webp' : '/logos/artist-webdesign-mark.webp'}
        alt=""
        width={520}
        height={320}
        loading="lazy"
        decoding="async"
        style={{ height: '1.75em', width: 'auto' }}
      />
      <span>
        {en ? 'Website by ' : 'Website von '}
        <a
          href="https://www.artist-webdesign.de/"
          target="_blank"
          rel="noopener"
          style={{ color: 'inherit', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '0.2em' }}
        >
          Artist Webdesign
        </a>
        <br />
        <span style={{ opacity: 0.75 }}>
          {en ? 'Web design for artists and small businesses' : 'Webdesign für Artists und kleine Unternehmen'}
        </span>
      </span>
    </p>
  )
}
