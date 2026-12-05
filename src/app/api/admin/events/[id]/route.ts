import { NextRequest, NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { toStoredTime } from '@/lib/event-time'
import { isValidTrailerInput } from '@/lib/event-trailer'
import { artistIdsSchema } from '@/lib/artist-validation'
import type { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { revalidateInhalte } from '@/lib/revalidate-content'
import { eventPfade, meldeImHintergrund, oeffentlichBetroffen } from '@/lib/indexnow'

/**
 * Siehe src/lib/db-courses.ts: der exportierte prisma-Client ist als `any`
 * typisiert, deshalb kommt auch der Transaktions-Client untypisiert an.
 */
type Tx = Omit<PrismaClient, '$transaction' | '$connect' | '$disconnect' | '$on' | '$use' | '$extends'>

const translationSchema = z.object({
  title: z.string().optional(),
  subtitle: z.string().optional().nullable(),
  description: z.string().optional(),
  highlights: z.array(z.string()).optional(),
  price: z.string().optional().nullable(),
})

const eventUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  subtitle: z.string().optional().nullable(),
  description: z.string().min(1).optional(),
  date: z.string().transform((val) => val ? new Date(val) : undefined).optional(),
  endDate: z.string().optional().nullable().transform((val) => (val && val !== '') ? new Date(val) : null),
  time: z.string().optional().nullable(),
  endTime: z.string().optional().nullable(),
  location: z.string().min(1).optional(),
  category: z.enum(['SHOW', 'PREMIERE', 'FESTIVAL', 'WORKSHOP', 'OPEN_TRAINING', 'KINDERTRAINING', 'BUSINESS', 'OPEN_AIR', 'EVENT']).optional(),
  ticketUrl: z.string().optional().nullable().or(z.literal('')),
  price: z.string().optional().nullable(),
  // Siehe POST-Route: die Prüfung darf nicht nur im Formular stehen.
  trailerUrl: z
    .string()
    .optional()
    .nullable()
    .refine(isValidTrailerInput, 'Trailer muss ein YouTube-/Vimeo-Link oder ein Pfad wie /videos/trailer.mp4 sein'),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  featured: z.boolean().optional(),
  soldOut: z.boolean().optional(),
  highlights: z.array(z.string()).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  recurrence: z.enum(['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY']).optional().nullable().or(z.literal('')),
  recurrenceEnd: z.string().optional().nullable().transform((val) => (val && val !== '') ? new Date(val) : null),
  translations: z.record(z.string(), translationSchema).optional(),
  // Fehlt das Feld, bleiben die Artists unverändert. Ein leeres Array entfernt alle.
  artistIds: artistIdsSchema.optional(),
})

// GET - Get single event
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.VIEWER)
  if (guard.response) return guard.response

  const { id } = await params
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      articles: {
        include: { article: { select: { id: true, title: true, slug: true } } }
      },
      childEvents: { select: { id: true, date: true, status: true } },
      artists: { orderBy: { position: 'asc' }, select: { artistId: true } },
    },
  })

  if (!event) {
    return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  }

  return NextResponse.json(event)
}

// PUT - Update event
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.EDITOR)
  if (guard.response) return guard.response

  const { id } = await params

  try {
    const body = await request.json()
    const { artistIds, ...data } = eventUpdateSchema.parse(body)

    // Clean up empty strings to null
    const cleanData: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(data)) {
      if (value === '') {
        cleanData[key] = null
      } else if (value !== undefined) {
        cleanData[key] = value
      }
    }

    // Uhrzeiten einheitlich als "HH:MM" ablegen, egal woher der Aufruf kommt.
    for (const key of ['time', 'endTime'] as const) {
      if (key in cleanData) {
        cleanData[key] = toStoredTime(cleanData[key] as string | null)
      }
    }

    // Status vor dem Speichern, für die Suchmaschinen-Meldung unten.
    const vorher = await prisma.event.findUnique({ where: { id }, select: { status: true } })

    // Artists komplett ersetzen statt abzugleichen, wie die Slots bei Kursen.
    // In einer Transaktion, damit ein Fehler keine halbe Liste hinterlässt.
    const event = await prisma.$transaction(async (tx: Tx) => {
      if (artistIds) {
        await tx.eventArtist.deleteMany({ where: { eventId: id } })
        await tx.eventArtist.createMany({
          data: artistIds.map((artistId, position) => ({ eventId: id, artistId, position })),
        })
      }
      return tx.event.update({
        where: { id },
        data: cleanData,
      })
    })

    await revalidateInhalte()
    if (oeffentlichBetroffen(vorher?.status, event.status)) {
      meldeImHintergrund(eventPfade(event.slug))
    }
    return NextResponse.json(event)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 })
    }
    console.error('Error updating event:', error)
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 })
  }
}

// DELETE - Delete event
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.SUPER_ADMIN)
  if (guard.response) return guard.response

  const { id } = await params

  try {
    const geloescht = await prisma.event.delete({ where: { id } })
    await revalidateInhalte()
    if (geloescht.status === 'PUBLISHED') meldeImHintergrund(eventPfade(geloescht.slug))
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting event:', error)
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 })
  }
}
