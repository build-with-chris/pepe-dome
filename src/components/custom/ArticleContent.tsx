import React from 'react'
import Link from 'next/link'
import ArtikelBild, { ArtikelBildreihe } from '@/components/custom/ArtikelBild'
import { istBildzeile, parseBild, type ArtikelBildDaten } from '@/lib/artikel-bild'
import { parseInline as zerlegeInline, type MarkdownInline } from '@/lib/markdown'
import { localizedHref, type Locale } from '@/i18n/config'

/**
 * ArticleContent — Renderer für Artikel-Inhalte aus der DB.
 *
 * Die Inhalte sind Klartext mit Konventionen statt sauberem Markdown:
 * - Absätze durch Leerzeile getrennt, aber einzelne Zeilen innerhalb
 *   eines Blocks tragen eigene Semantik:
 *   - kurze Zeile ohne Satzzeichen am Ende → Zwischenüberschrift
 *   - "Montag — Kursname …"-Zeilenläufe → Aufzählung
 *   - "Name, Rolle:" direkt vor einem „Zitat" → Sprecher-Label
 *   - „…" -Blöcke → Zitate
 *   - "Label: Text"-Absätze → Bullet-Points mit fettem Lead
 * - Markdown aus der Formatier-Leiste im Admin: ##, ###, **fett**, *kursiv*,
 *   [Link](Adresse), "- " und "> " für hervorgehobene Zitate
 * - Bildzeilen aus dem Bild-Dialog, siehe src/lib/artikel-bild.ts
 *
 * Der Renderer arbeitet deshalb zeilenbasiert mit Block-Kontext und
 * setzt die Muster typografisch sauber.
 *
 * Er braucht einen Vorfahren mit `@container`, daran messen sich die Bilder.
 */

interface ArticleContentProps {
  content: string
  /** Sprache der Seite, damit ein Link auf /training in der Sprache bleibt */
  lang?: Locale
  /** Vorschau im Admin: zeigt Hinweise, wo die Website ein Bild weglässt */
  vorschau?: boolean
}

type Line = {
  text: string
  blockIdx: number
  idxInBlock: number
  blockLen: number
}

/** Nur Ziele, die ein Link haben darf. `javascript:` und Ähnliches bleibt Text. */
function istErlaubtesZiel(href: string): boolean {
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href)
}

const LINK_CLASSES =
  'text-[var(--pepe-white)] underline decoration-[var(--pepe-gold)] decoration-2 underline-offset-4 ' +
  'transition-colors hover:text-[var(--pepe-accent-text)]'

function zeigeInline(teile: MarkdownInline[], keyPrefix: string, lang: Locale): React.ReactNode[] {
  return teile.map((teil, index) => {
    const key = `${keyPrefix}-${index}`
    switch (teil.type) {
      case 'text':
        return <React.Fragment key={key}>{teil.value}</React.Fragment>
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-[var(--pepe-white)]">
            {zeigeInline(teil.children, key, lang)}
          </strong>
        )
      case 'italic':
        return <em key={key}>{zeigeInline(teil.children, key, lang)}</em>
      case 'link': {
        const inhalt = zeigeInline(teil.children, key, lang)
        if (!istErlaubtesZiel(teil.href)) return <React.Fragment key={key}>{inhalt}</React.Fragment>
        if (teil.href.startsWith('/')) {
          return (
            <Link key={key} href={localizedHref(lang, teil.href)} className={LINK_CLASSES}>
              {inhalt}
            </Link>
          )
        }
        const extern = /^https?:/i.test(teil.href)
        return (
          <a
            key={key}
            href={teil.href}
            className={LINK_CLASSES}
            {...(extern ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {inhalt}
          </a>
        )
      }
    }
  })
}

function isQuote(text: string): boolean {
  return /^[„“"']/.test(text)
}

/** "Montag — Circus Dome Lab …" — kurzer Lead, dann Em-Dash */
function isDashItem(text: string): boolean {
  const idx = text.indexOf(' — ')
  return idx > 1 && idx <= 40
}

/** Zeile, die für sich steht: Bild oder hervorgehobenes Zitat */
function istEigenerBaustein(text: string): boolean {
  return istBildzeile(text) || text.startsWith('>')
}

/** Kurze Zeile ohne Satzende → wirkt wie eine Überschrift */
function looksLikeHeading(text: string): boolean {
  if (text.length < 8 || text.length > 90) return false
  if (/[.!?;,:]$/.test(text)) return false
  if (text.startsWith('- ') || text.startsWith('**') || isQuote(text) || isDashItem(text)) return false
  return true
}

/** "Label: Text" mit kurzem Label ohne Satzzeichen → Bullet mit fettem Lead */
function splitLeadLabel(text: string): { label: string; rest: string } | null {
  const match = /^([^.!?:\n]{3,60}):\s+(.+)$/.exec(text)
  if (!match || match[1].includes('http')) return null
  return { label: match[1], rest: match[2] }
}

const H2_CLASSES =
  'text-3xl @3xl:text-[2.6rem] font-bold text-[var(--pepe-white)] mt-16 @3xl:mt-20 mb-6 leading-[1.12] text-balance'
const H3_CLASSES = 'text-xl @3xl:text-2xl font-bold text-[var(--pepe-white)] mt-10 mb-4 leading-snug'
const P_CLASSES = 'text-lg @3xl:text-[1.1875rem] text-[var(--pepe-t80)] leading-[1.75] mb-6'

/** Großer Anfangsbuchstabe am ersten Absatz, wie in einem Heft */
const INITIAL_CLASSES =
  'first-letter:float-left first-letter:mr-3 first-letter:mt-[0.08em] first-letter:text-[6.4rem] ' +
  'first-letter:font-bold first-letter:leading-[0.74] first-letter:text-[var(--pepe-white)] ' +
  'first-letter:[font-family:var(--font-display)]'

/** Kürzere Absätze sind niedriger als der Buchstabe, da wirkt er verloren */
const INITIAL_AB_ZEICHEN = 220

/** Ein großes I ist in der Outfit nur ein Balken und liest sich nicht als Buchstabe */
const INITIAL_MOEGLICH = /^(?!I)\p{L}/u

/** Ab dieser Überschrift folgt das Kleingedruckte am Ende des Artikels */
const KLEINGEDRUCKTES = /^(Quellen|Quellen und Bilder|Literatur|Bildnachweise|Sources|References)$/i

function BulletItem({ children, klein }: { children: React.ReactNode; klein?: boolean }) {
  if (klein) {
    return (
      <li className="m-0 text-sm leading-relaxed text-[var(--pepe-t64)] [overflow-wrap:anywhere]">
        {children}
      </li>
    )
  }
  return (
    <li className="relative m-0 pl-7 text-lg @3xl:text-[1.1875rem] text-[var(--pepe-t80)] leading-[1.75]">
      <span
        aria-hidden="true"
        className="absolute left-0 top-[0.7em] h-2 w-2 rounded-full bg-[var(--pepe-gold)]"
      />
      {children}
    </li>
  )
}

/** Hervorgehobenes Zitat oder Kernsatz, groß gesetzt */
function Kernzitat({ children, von }: { children: React.ReactNode; von?: React.ReactNode }) {
  return (
    <figure className="clear-both my-14 @5xl:-mx-16">
      <blockquote className="m-0 border-0 p-0 text-center text-[1.7rem] font-semibold leading-[1.25] text-balance text-[var(--pepe-white)] [font-family:var(--font-display)] @3xl:text-[2.4rem] [&_*]:[font-family:inherit]">
        <span aria-hidden="true" className="mx-auto mb-6 block h-1 w-14 rounded-full bg-[var(--pepe-gold)]" />
        {children}
      </blockquote>
      {von && <figcaption className="mt-5 text-center text-sm text-[var(--pepe-t64)]">{von}</figcaption>}
    </figure>
  )
}

function Vorschauhinweis({ children }: { children: React.ReactNode }) {
  return (
    <p className="my-8 rounded-lg border border-[var(--pepe-error)] p-4 text-sm text-[var(--pepe-white)]">
      {children}
    </p>
  )
}

export default function ArticleContent({ content, lang = 'de', vorschau = false }: ArticleContentProps) {
  const parseInline = (text: string, key: string) => zeigeInline(zerlegeInline(text), key, lang)

  // Blöcke splitten, dann zeilenweise mit Block-Kontext flach auslegen
  const lines: Line[] = []
  content.split(/\n\s*\n/).forEach((block, blockIdx) => {
    const blockLines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    blockLines.forEach((text, idxInBlock) => {
      lines.push({ text, blockIdx, idxInBlock, blockLen: blockLines.length })
    })
  })

  const elements: React.ReactNode[] = []
  let bullets: React.ReactNode[] = []
  let bulletsAreLeadLabels = false
  let klein = false

  const flushBullets = (key: string) => {
    if (bullets.length === 0) return
    elements.push(
      <ul key={key} className={`list-none pl-0 my-0 mb-8 flex flex-col ${klein ? 'gap-2.5' : 'gap-4'}`}>
        {bullets}
      </ul>
    )
    bullets = []
    bulletsAreLeadLabels = false
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const { text } = line
    const next = lines[i + 1]
    const prev = lines[i - 1]
    const sameBlockNext = next && next.blockIdx === line.blockIdx ? next : null
    const sameBlockPrev = prev && prev.blockIdx === line.blockIdx ? prev : null
    const key = `l-${i}`

    // Bild, oder mehrere direkt untereinander als Reihe
    if (istBildzeile(text)) {
      flushBullets(`ul-${key}`)
      const reihe: ArtikelBildDaten[] = []
      let fehlerhaft = false
      for (; ; i++) {
        const bild = parseBild(lines[i].text)
        if (bild) reihe.push(bild)
        else fehlerhaft = true
        const folgende = lines[i + 1]
        if (!folgende || folgende.blockIdx !== line.blockIdx || !istBildzeile(folgende.text)) break
      }
      // Auf der Website fällt ein fehlerhaftes Bild weg, statt als Code dazustehen
      if (vorschau && fehlerhaft) {
        elements.push(
          <Vorschauhinweis key={`${key}-hinweis`}>
            Hier fehlt ein Bild. Die Zeile hat einen Tippfehler, oder das Bild liegt auf einer
            fremden Website. Bitte über den Knopf „Bild“ hochladen.
          </Vorschauhinweis>
        )
      }
      if (reihe.length === 1) {
        elements.push(<ArtikelBild key={key} bild={reihe[0]} />)
      } else {
        const proReihe = reihe.length === 4 ? 2 : 3
        for (let ab = 0; ab < reihe.length; ab += proReihe) {
          elements.push(<ArtikelBildreihe key={`${key}-${ab}`} bilder={reihe.slice(ab, ab + proReihe)} />)
        }
      }
      continue
    }

    // "> " → großes Zitat. Letzte Zeile "> Von: Name" nennt, wer es gesagt hat.
    if (text.startsWith('>')) {
      flushBullets(`ul-${key}`)
      const zeilen = [text]
      while (lines[i + 1]?.blockIdx === line.blockIdx && lines[i + 1].text.startsWith('>')) {
        zeilen.push(lines[i + 1].text)
        i++
      }
      const sauber = zeilen.map((z) => z.replace(/^>\s*/, '')).filter(Boolean)
      const von = sauber.length > 1 ? /^(?:Von|By):\s*(.+)$/.exec(sauber[sauber.length - 1])?.[1] : undefined
      const zitat = (von ? sauber.slice(0, -1) : sauber).join(' ')
      if (zitat) {
        elements.push(
          <Kernzitat key={key} von={von ? parseInline(von, `${key}-von`) : undefined}>
            {parseInline(zitat, key)}
          </Kernzitat>
        )
      }
      continue
    }

    // Trennlinie: "---" / "***" / "———"
    if (/^(-{3,}|\*{3,}|—{3,})$/.test(text)) {
      flushBullets(`ul-${key}`)
      elements.push(<hr key={key} className="border-0 border-t border-[var(--pepe-line)] my-10" />)
      continue
    }

    // Explizites Markdown: ## / ###
    if (text.startsWith('### ')) {
      flushBullets(`ul-${key}`)
      elements.push(<h3 key={key} className={H3_CLASSES}>{parseInline(text.slice(4), key)}</h3>)
      continue
    }
    if (text.startsWith('## ')) {
      flushBullets(`ul-${key}`)
      const titel = text.slice(3).trim()
      klein = KLEINGEDRUCKTES.test(titel)
      elements.push(
        klein ? (
          <h2
            key={key}
            className="clear-both mt-20 mb-5 border-t border-[var(--pepe-line)] pt-8 text-sm font-semibold uppercase tracking-widest text-[var(--pepe-t64)]"
          >
            {titel}
          </h2>
        ) : (
          <h2 key={key} className={H2_CLASSES}>{parseInline(titel, key)}</h2>
        )
      )
      continue
    }

    // Echte "- "-Listenzeile
    if (text.startsWith('- ')) {
      if (bulletsAreLeadLabels) flushBullets(`ul-${key}`)
      bullets.push(<BulletItem key={key} klein={klein}>{parseInline(text.slice(2), key)}</BulletItem>)
      continue
    }

    // "Montag — Kurs …"-Läufe: mindestens zwei Dash-Zeilen hintereinander
    if (
      isDashItem(text) &&
      ((sameBlockPrev && isDashItem(sameBlockPrev.text)) || (sameBlockNext && isDashItem(sameBlockNext.text)))
    ) {
      if (bulletsAreLeadLabels) flushBullets(`ul-${key}`)
      const dashIdx = text.indexOf(' — ')
      bullets.push(
        <BulletItem key={key}>
          <strong className="font-semibold text-[var(--pepe-white)]">{text.slice(0, dashIdx)}</strong>
          {' · '}
          {parseInline(text.slice(dashIdx + 3), key)}
        </BulletItem>
      )
      continue
    }

    // „Zitat" → Blockquote
    if (isQuote(text)) {
      flushBullets(`ul-${key}`)
      elements.push(
        <blockquote
          key={key}
          className="border-l-4 border-[var(--pepe-gold)] pl-5 my-8 text-lg md:text-xl text-[var(--pepe-t80)] italic leading-[1.7]"
        >
          {parseInline(text, key)}
        </blockquote>
      )
      continue
    }

    // Kurze Zeile mit ":" am Ende
    if (text.endsWith(':') && text.length <= 80) {
      flushBullets(`ul-${key}`)
      if (next && isQuote(next.text)) {
        // Sprecher-Label direkt vor einem Zitat
        elements.push(
          <p key={key} className="mt-10 mb-0 text-base font-semibold text-[var(--pepe-white)]">
            {text.slice(0, -1)}
          </p>
        )
      } else {
        // Einleitung einer Aufzählung / eines Abschnitts
        elements.push(<h3 key={key} className={H3_CLASSES}>{text.slice(0, -1)}</h3>)
      }
      continue
    }

    // Überschrift-Zeile innerhalb eines Blocks (weitere Zeilen folgen)
    if (sameBlockNext && !istEigenerBaustein(sameBlockNext.text) && looksLikeHeading(text)) {
      flushBullets(`ul-${key}`)
      elements.push(<h2 key={key} className={H2_CLASSES}>{text}</h2>)
      continue
    }

    // "Label: Text"-Absatz → Bullet mit fettem Lead (nur eigenständige Blöcke)
    if (line.blockLen === 1) {
      const lead = splitLeadLabel(text)
      if (lead) {
        if (!bulletsAreLeadLabels) flushBullets(`ul-${key}`)
        bulletsAreLeadLabels = true
        bullets.push(
          <BulletItem key={key}>
            <strong className="font-semibold text-[var(--pepe-white)]">{lead.label}:</strong>{' '}
            {parseInline(lead.rest, key)}
          </BulletItem>
        )
        continue
      }
    }

    // Normaler Absatz — aufeinanderfolgende Fließtextzeilen desselben
    // Blocks zu einem Absatz zusammenfassen
    flushBullets(`ul-${key}`)
    const parts = [text]
    while (
      i + 1 < lines.length &&
      lines[i + 1].blockIdx === line.blockIdx &&
      !lines[i + 1].text.startsWith('- ') &&
      !lines[i + 1].text.startsWith('#') &&
      !istEigenerBaustein(lines[i + 1].text) &&
      !isQuote(lines[i + 1].text) &&
      !isDashItem(lines[i + 1].text) &&
      !(lines[i + 1].text.endsWith(':') && lines[i + 1].text.length <= 80)
    ) {
      parts.push(lines[i + 1].text)
      i++
    }
    const absatz = parts.join(' ')
    const mitInitial = elements.length === 0 && absatz.length >= INITIAL_AB_ZEICHEN && INITIAL_MOEGLICH.test(absatz)
    elements.push(
      <p key={key} className={mitInitial ? `${P_CLASSES} ${INITIAL_CLASSES}` : P_CLASSES}>
        {parseInline(absatz, key)}
      </p>
    )
  }

  flushBullets('ul-end')

  return <div className="flow-root">{elements}</div>
}
