/**
 * Typisierter Zugang zur Datenbank für die Buchung.
 *
 * `prisma` aus src/lib/prisma.ts ist `any`. Hier bekommt es seinen Typ zurück,
 * weil bei Geld und Plätzen ein Tippfehler im Feldnamen auffallen soll.
 *
 * Achtung: Auf Vercel gibt es je Instanz nur eine Verbindung. In einer
 * Transaktion darf deshalb nie `db` benutzt werden, nur `tx`, sonst wartet der
 * Aufruf auf sich selbst.
 */

import { Prisma, type PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export const db = prisma as PrismaClient
export type Tx = Prisma.TransactionClient
export type Db = PrismaClient | Tx

export function transaktion<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(fn, { maxWait: 10_000, timeout: 20_000 })
}

/** Verstoß gegen einen eindeutigen Index. */
export function istDoppelt(fehler: unknown): boolean {
  return fehler instanceof Prisma.PrismaClientKnownRequestError && fehler.code === 'P2002'
}
