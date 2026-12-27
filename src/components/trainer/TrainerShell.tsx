'use client'

/** Schlanker Rahmen des Trainerbereichs, gedacht fürs Handy. */

import type { ReactNode } from 'react'
import { UserButton } from '@clerk/nextjs'
import Image from 'next/image'
import Link from 'next/link'
import { TestzugangAbmelden } from '@/components/admin/TestzugangAuswahl'
import { skipClerkInDev } from '@/lib/clerk-dev'

export default function TrainerShell({
  name,
  insPanel,
  children,
}: {
  name: string
  insPanel: boolean
  children: ReactNode
}) {
  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      <header className="border-b border-white/[0.06] bg-[#0c0c0e]">
        <div className="mx-auto flex min-h-14 max-w-2xl flex-wrap items-center gap-x-3 px-4">
          <Link href="/trainer" className="flex min-h-11 items-center gap-3">
            <Image src="/PEPE_logos_dome.svg" alt="Pepe Dome" width={120} height={32} className="h-8 w-auto" />
            <span className="rounded bg-[#016dca]/15 px-2 py-1 text-xs font-semibold text-pepe-accent-text">
              Trainer
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-3">
            {insPanel && (
              <Link
                href="/admin"
                className="flex min-h-11 items-center text-sm text-white/70 underline underline-offset-4 hover:text-white"
              >
                Zum Admin
              </Link>
            )}
            <span className="hidden max-w-40 truncate text-sm text-white/60 sm:block">{name}</span>
            {/* Ohne Clerk gibt es keinen ClerkProvider, der Knopf würde abstürzen. */}
            {skipClerkInDev ? (
              <TestzugangAbmelden />
            ) : (
              <UserButton afterSignOutUrl="/" appearance={{ elements: { avatarBox: 'w-9 h-9' } }} />
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">{children}</main>
    </div>
  )
}
