'use client'

export default function Fehler({ reset }: { reset: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-2xl font-semibold text-white">Das hat nicht geklappt</h1>
      <p className="mt-3 text-base text-white/70">Die Seite konnte nicht geladen werden.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 min-h-11 rounded-lg border border-white/30 px-4 text-base font-medium text-white hover:bg-white/10"
      >
        Noch einmal versuchen
      </button>
    </div>
  )
}
