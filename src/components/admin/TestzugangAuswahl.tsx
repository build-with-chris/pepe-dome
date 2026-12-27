import { ROLES, getRoleDisplayName } from '@/lib/roles'

const ROLLEN = [
  { rolle: ROLES.SUPER_ADMIN, hinweis: 'Darf alles, auch senden und löschen.' },
  { rolle: ROLES.EDITOR, hinweis: 'Inhalte anlegen und bearbeiten.' },
  { rolle: ROLES.VIEWER, hinweis: 'Nur lesen.' },
  { rolle: ROLES.TRAINER, hinweis: 'Nur der Trainerbereich mit eigenen Kursen.' },
] as const

/**
 * Rollenwahl fuer den lokalen Testzugang, anstelle des Clerk-Formulars.
 *
 * Ein schlichtes Formular ohne JavaScript. Jeder Knopf schickt seine Rolle an
 * /admin/testzugang, die Route setzt das Cookie und leitet ins Panel.
 */
export function TestzugangAuswahl() {
  return (
    <div>
      <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 text-sm text-amber-200 leading-relaxed mb-6">
        Lokaler Testzugang. Clerk ist abgeschaltet und die Datenbank läuft auf diesem Rechner.
        Wähle eine Rolle, mit der du das Panel ansehen willst.
      </p>

      <form method="post" action="/admin/testzugang" className="flex flex-col gap-3">
        {ROLLEN.map(({ rolle, hinweis }) => (
          <button
            key={rolle}
            type="submit"
            name="rolle"
            value={rolle}
            className="w-full rounded-xl bg-white/10 hover:bg-white/20 text-left px-5 py-3 transition-colors"
          >
            <span className="block text-white font-semibold">
              Als {getRoleDisplayName(rolle)} öffnen
            </span>
            <span className="block text-sm text-gray-400">{hinweis}</span>
          </button>
        ))}
      </form>
    </div>
  )
}

/**
 * Ersatz fuer den Clerk-Knopf in der Admin-Oberflaeche: zurueck zur Rollenwahl.
 * Ohne ClerkProvider wuerde <UserButton/> beim Rendern abstuerzen.
 */
export function TestzugangAbmelden({ className }: { className?: string }) {
  return (
    <form method="post" action="/admin/testzugang" className={className}>
      <button
        type="submit"
        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
      >
        Testzugang beenden
      </button>
    </form>
  )
}
