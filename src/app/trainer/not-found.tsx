import Link from 'next/link'

export default function NichtGefunden() {
  return (
    <>
      <h1 className="text-2xl font-semibold text-white">Kurs nicht gefunden</h1>
      <p className="mt-3 text-base text-white/70">
        Diesen Termin gibt es nicht, oder er ist jemand anderem zugeteilt.
      </p>
      <Link
        href="/trainer"
        className="mt-4 inline-flex min-h-11 items-center text-base text-pepe-accent-text underline underline-offset-4"
      >
        Zurück zu den Kursen
      </Link>
    </>
  )
}
