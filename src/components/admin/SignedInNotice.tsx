'use client'

import { SignOutButton, useAuth, useUser } from '@clerk/nextjs'

/**
 * Hinweis auf der Login-Seite fuer alle, die schon angemeldet sind.
 *
 * Clerk laeuft im Single-Session-Modus. Ist jemand angemeldet, blendet <SignIn/>
 * das Formular aus und leitet nach /admin weiter. Klappt diese Weiterleitung
 * nicht, etwa weil der Browser eine Sitzung haelt, die der Server nicht
 * annimmt, bleibt eine leere Seite stehen: Logo, Ueberschrift, sonst nichts.
 * Dieser Hinweis fuellt genau diese Luecke und bietet zwei Auswege.
 *
 * <SignIn/> bleibt daneben eingehaengt. Nach einem frischen Login soll Clerk
 * die Weiterleitung selbst zu Ende bringen, der Hinweis ist nur kurz zu sehen.
 *
 * Bewusst useAuth statt <SignedIn>: Aus einer Server-Komponente importiert,
 * waere <SignedIn> die Serverfassung und wuerde den Login-Stand des Servers
 * zeigen. Die leere Seite entsteht aber gerade dann, wenn Browser und Server
 * sich nicht einig sind. Sitzungen mit offenen Schritten (pending) zaehlen
 * hier als abgemeldet, die fuehrt <SignIn/> selbst zu Ende.
 */
export function SignedInNotice() {
  const { isLoaded, userId } = useAuth()
  const { user } = useUser()

  if (!isLoaded || !userId) return null

  const email = user?.primaryEmailAddress?.emailAddress

  return (
    <div className="text-center">
      {email && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4 mb-6 text-left">
          <p className="text-[11px] uppercase tracking-widest text-white/40 mb-1">
            Angemeldet als
          </p>
          <p className="text-sm text-white/90 break-all">{email}</p>
        </div>
      )}

      <p className="text-gray-400 text-sm leading-relaxed mb-6">
        Du bist schon angemeldet. Das Dashboard sollte sich gleich öffnen. Wenn nicht, geht es
        hier weiter. Willst du mit einem anderen Konto hinein, melde dich ab.
      </p>

      <div className="flex flex-col gap-3">
        {/*
          Absichtlich ein normaler Link statt next/link: Ein voller Seitenaufruf
          laesst die Middleware die Sitzung mit Clerk abgleichen. Eine
          clientseitige Navigation tut das nicht und landet wieder hier.
        */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/admin"
          className="w-full rounded-xl bg-[#016dca] hover:bg-[#0180e8] text-white font-semibold py-3 transition-colors"
        >
          Zum Dashboard
        </a>

        <SignOutButton redirectUrl="/admin/sign-in">
          <button className="w-full rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium py-3 transition-colors">
            Abmelden
          </button>
        </SignOutButton>
      </div>
    </div>
  )
}
