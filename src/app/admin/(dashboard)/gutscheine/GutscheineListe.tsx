'use client'

/**
 * Gutschein-Bestellungen: wer hat bestellt, wer hat bezahlt, was ist eingelöst.
 *
 * Gedacht für zwei Momente. Am Schreibtisch: Eine Überweisung ist da, die
 * Nummer aus dem Verwendungszweck suchen und „Zahlung eingegangen“ klicken.
 * An der Abendkasse auf dem Handy: die Nummer vom Gutschein suchen und
 * „Einlösen“ klicken. Jede Aktion fragt einmal nach, weil sie eine Mail
 * auslöst oder sich nicht zurücknehmen lässt.
 *
 * Unter 1024 px stehen die Bestellungen als Karten untereinander. In der
 * Tabelle lägen Status und „Einlösen“ auf dem Handy rechts außerhalb des
 * Bildschirms, und genau die braucht die Abendkasse.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import DataTable, { type Column } from '@/components/admin/DataTable'
import { PageHeader } from '@/components/admin/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { datumKurz, euro } from '@/lib/gutscheine/pakete'
import { STATUS_LABEL, type Aktion, type GutscheinStatus } from '@/lib/gutscheine/validation'

type Bestellung = {
  id: string
  number: string
  status: GutscheinStatus
  tickets: number
  priceCent: number
  buyerName: string
  buyerEmail: string
  recipientName: string | null
  validUntil: string | null
  paidAt: string | null
  voucherSentAt: string | null
  redeemedAt: string | null
  createdAt: string
}

const STATUS_FARBE: Record<GutscheinStatus, string> = {
  BESTELLT: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  BEZAHLT: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  EINGELOEST: 'border-white/10 bg-white/[0.04] text-white/50',
  STORNIERT: 'border-white/10 bg-white/[0.04] text-white/30',
}

/** Rückfrage vor jeder Aktion: was passiert, und was steht auf dem Knopf. */
const RUECKFRAGE: Record<Aktion, { titel: string; text: (b: Bestellung) => string; knopf: string }> = {
  bezahlt: {
    titel: 'Zahlung eingegangen',
    text: (b) =>
      `${euro(b.priceCent)} mit dem Verwendungszweck ${b.number} sind auf dem Konto. Der Gutschein für ${b.tickets} Tickets geht jetzt per Mail an ${b.buyerEmail}.`,
    knopf: 'Gutschein verschicken',
  },
  'erneut-senden': {
    titel: 'Gutschein erneut senden',
    text: (b) => `Die Mail mit dem Gutschein ${b.number} geht noch einmal an ${b.buyerEmail}.`,
    knopf: 'Erneut senden',
  },
  eingeloest: {
    titel: 'Gutschein einlösen',
    text: (b) =>
      `Gutschein ${b.number} wird gegen ${b.tickets} Tickets getauscht. Danach gilt er nicht mehr. Das lässt sich nicht rückgängig machen.`,
    knopf: 'Einlösen',
  },
  storniert: {
    titel: 'Bestellung stornieren',
    text: (b) =>
      b.status === 'BEZAHLT'
        ? `Der bezahlte Gutschein ${b.number} von ${b.buyerName} wird ungültig, etwa nach einem Widerruf. ${euro(b.priceCent)} müssen von Hand zurücküberwiesen werden. Es geht keine Mail raus.`
        : `Die Bestellung ${b.number} von ${b.buyerName} wurde nie bezahlt und wird aussortiert. Es geht keine Mail raus.`,
    knopf: 'Stornieren',
  },
}

const tag = (wert: string) =>
  new Date(wert).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Berlin',
  })

/** Für die Suche nach der Nummer: Groß- und Kleinschreibung, Bindestriche und Leerzeichen egal. */
const nurZeichen = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '')

export default function GutscheineListe({
  darfBestaetigen,
  children,
}: {
  darfBestaetigen: boolean
  /** Steht zwischen Überschrift und Bestellungen. */
  children?: ReactNode
}) {
  const [bestellungen, setBestellungen] = useState<Bestellung[]>([])
  const [loading, setLoading] = useState(true)
  const [fehler, setFehler] = useState<string | null>(null)
  const [hinweis, setHinweis] = useState<string | null>(null)
  const [offen, setOffen] = useState<{ aktion: Aktion; bestellung: Bestellung } | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [suche, setSuche] = useState('')

  const treffer = useMemo(() => {
    const text = suche.trim().toLowerCase()
    if (!text) return bestellungen
    const zeichen = nurZeichen(text)
    return bestellungen.filter(
      (b) =>
        b.buyerName.toLowerCase().includes(text) ||
        b.buyerEmail.toLowerCase().includes(text) ||
        (b.recipientName ?? '').toLowerCase().includes(text) ||
        (zeichen.length > 0 && nurZeichen(b.number).includes(zeichen))
    )
  }, [bestellungen, suche])

  useEffect(() => {
    async function laden() {
      try {
        const res = await fetch('/api/admin/gutscheine')
        if (!res.ok) throw new Error('Die Bestellungen konnten nicht geladen werden')
        const body = await res.json()
        setBestellungen(body.bestellungen ?? [])
      } catch (error) {
        setFehler(
          error instanceof Error ? error.message : 'Die Bestellungen konnten nicht geladen werden'
        )
      } finally {
        setLoading(false)
      }
    }
    laden()
  }, [])

  async function ausfuehren() {
    if (!offen) return
    const { aktion, bestellung } = offen
    setLaeuft(true)
    setFehler(null)
    setHinweis(null)
    try {
      const res = await fetch(`/api/admin/gutscheine/${bestellung.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aktion }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error ?? 'Das hat nicht geklappt')

      if (body?.bestellung) {
        setBestellungen((liste) =>
          liste.map((b) => (b.id === bestellung.id ? { ...b, ...body.bestellung } : b))
        )
      }
      if (body?.mailFehler) {
        setFehler(
          `Die Zahlung ist vermerkt, aber die Mail an ${bestellung.buyerEmail} ging nicht raus: ${body.mailFehler}. Bitte „Erneut senden“ klicken.`
        )
      } else if (aktion === 'bezahlt' || aktion === 'erneut-senden') {
        setHinweis(`Der Gutschein ${bestellung.number} ist an ${bestellung.buyerEmail} verschickt.`)
      } else if (aktion === 'eingeloest') {
        setHinweis(`Gutschein ${bestellung.number} ist eingelöst: ${bestellung.tickets} Tickets ausgeben.`)
      }
    } catch (error) {
      setFehler(error instanceof Error ? error.message : 'Das hat nicht geklappt')
    } finally {
      setLaeuft(false)
      setOffen(null)
    }
  }

  const status = (row: Bestellung) => (
    <span className="block">
      <span
        className={`inline-block rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${STATUS_FARBE[row.status]}`}
      >
        {STATUS_LABEL[row.status]}
      </span>
      {row.status === 'BEZAHLT' && !row.voucherSentAt && (
        <span className="mt-1 block text-[12px] font-medium text-red-300">Mail offen</span>
      )}
      {row.status === 'BEZAHLT' && row.validUntil && (
        <span className="mt-1 block text-[12px] text-white/40">
          gültig bis {datumKurz(row.validUntil)}
        </span>
      )}
      {row.status === 'EINGELOEST' && row.redeemedAt && (
        <span className="mt-1 block text-[12px] text-white/40">am {tag(row.redeemedAt)}</span>
      )}
    </span>
  )

  const columns: Column<Bestellung>[] = [
    {
      header: 'Nummer',
      accessorKey: 'number',
      sortable: true,
      cell: (row) => (
        <span className="block">
          <span className="whitespace-nowrap font-mono font-medium text-white">{row.number}</span>
          <span className="block text-[12px] text-white/40">bestellt am {tag(row.createdAt)}</span>
        </span>
      ),
    },
    {
      header: 'Käufer:in',
      accessorKey: 'buyerName',
      sortable: true,
      cell: (row) => (
        <span className="block">
          <span className="text-white/80">{row.buyerName}</span>
          <span className="block text-[12px] text-white/40">{row.buyerEmail}</span>
        </span>
      ),
    },
    {
      header: 'Paket',
      accessorKey: 'tickets',
      sortable: true,
      cell: (row) => (
        <span className="text-white/70">
          {row.tickets} Tickets, {euro(row.priceCent)}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      sortable: true,
      cell: (row) => status(row),
    },
  ]

  const knopf = (aktion: Aktion, bestellung: Bestellung, text: string, hervorgehoben = false) => (
    <Button
      variant={hervorgehoben ? 'primary' : 'ghost'}
      size="xs"
      onClick={() => setOffen({ aktion, bestellung })}
    >
      {text}
    </Button>
  )

  const actions = (row: Bestellung) => (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {row.status === 'BESTELLT' && darfBestaetigen && (
        <>
          {knopf('bezahlt', row, 'Zahlung eingegangen', true)}
          {knopf('storniert', row, 'Stornieren')}
        </>
      )}
      {row.status === 'BEZAHLT' && (
        <>
          {knopf('eingeloest', row, 'Einlösen', true)}
          {darfBestaetigen && knopf('erneut-senden', row, 'Erneut senden')}
          {darfBestaetigen && knopf('storniert', row, 'Stornieren')}
        </>
      )}
      {(row.status === 'BEZAHLT' || row.status === 'EINGELOEST') && (
        <a href={`/api/admin/gutscheine/${row.id}/pdf`} target="_blank" rel="noreferrer">
          <Button variant="ghost" size="xs">
            PDF
          </Button>
        </a>
      )}
    </div>
  )

  const rueckfrage = offen ? RUECKFRAGE[offen.aktion] : null

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gutscheine"
        description="Bestellungen per Überweisung. Ist das Geld da, geht der Gutschein per Mail raus. An der Abendkasse wird er hier eingelöst."
      />

      {children}

      {fehler && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {fehler}
        </div>
      )}
      {hinweis && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {hinweis}
        </div>
      )}

      <Input
        type="search"
        aria-label="Gutscheine durchsuchen"
        placeholder="Nummer, Name oder Mail suchen…"
        value={suche}
        onChange={(e) => setSuche(e.target.value)}
        className="max-w-md"
      />

      <div className="hidden lg:block">
        <DataTable
          data={treffer}
          columns={columns}
          getRowKey={(row) => row.id}
          loading={loading}
          emptyMessage={suche ? 'Kein Gutschein gefunden' : 'Noch keine Gutscheine bestellt'}
          actions={actions}
        />
      </div>

      <ul className="space-y-3 lg:hidden">
        {loading && <li className="text-sm text-white/40">Lädt…</li>}
        {!loading && treffer.length === 0 && (
          <li className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-6 text-center text-sm text-white/40">
            {suche ? 'Kein Gutschein gefunden' : 'Noch keine Gutscheine bestellt'}
          </li>
        )}
        {treffer.map((row) => (
          <li
            key={row.id}
            className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="whitespace-nowrap font-mono text-lg font-medium text-white">
                {row.number}
              </span>
              <span className="shrink-0 text-right">{status(row)}</span>
            </div>
            <div className="text-sm leading-relaxed">
              <p className="text-white/80">
                {row.tickets} Tickets, {euro(row.priceCent)}
                {row.recipientName && <span className="text-white/50"> · für {row.recipientName}</span>}
              </p>
              <p className="text-white/50">
                {row.buyerName} · <span className="break-all">{row.buyerEmail}</span>
              </p>
              <p className="text-[12px] text-white/40">bestellt am {tag(row.createdAt)}</p>
            </div>
            <div className="[&>div]:justify-start">{actions(row)}</div>
          </li>
        ))}
      </ul>

      <Dialog open={!!offen} onOpenChange={(auf) => !auf && !laeuft && setOffen(null)}>
        <DialogContent className="bg-[#111113] border-white/[0.08]">
          <DialogHeader>
            <DialogTitle className="text-white">{rueckfrage?.titel}</DialogTitle>
            <DialogDescription className="text-white/50">
              {offen && rueckfrage?.text(offen.bestellung)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setOffen(null)} disabled={laeuft}>
              Abbrechen
            </Button>
            <Button variant="primary" onClick={ausfuehren} disabled={laeuft}>
              {laeuft ? 'Einen Moment…' : rueckfrage?.knopf}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
