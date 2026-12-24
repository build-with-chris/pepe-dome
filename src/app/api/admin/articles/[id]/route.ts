import { NextRequest, NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { z } from 'zod'
import { revalidateInhalte } from '@/lib/revalidate-content'
import { artikelPfade, meldeImHintergrund, oeffentlichBetroffen } from '@/lib/indexnow'
import { transformArticle } from '@/lib/db-data'
import { artikelBildSchema } from '@/lib/validation'

const translationSchema = z.object({
  title: z.string().optional(),
  excerpt: z.string().optional(),
  content: z.string().optional(),
})

const articleUpdateSchema = z.object({
  title: z.string().min(1).optional(),
  excerpt: z.string().min(1).optional(),
  content: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
  author: z.string().min(1).optional(),
  imageUrl: artikelBildSchema,
  tags: z.array(z.string()).optional(),
  featured: z.boolean().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  eventIds: z.array(z.string()).optional(),
  translations: z.record(z.string(), translationSchema).optional(),
})

// GET - Get single article
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.VIEWER)
  if (guard.response) return guard.response

  const { id } = await params
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      events: {
        include: { event: { select: { id: true, title: true, slug: true, date: true } } }
      },
    },
  })

  if (!article) {
    return NextResponse.json({ error: 'Article not found' }, { status: 404 })
  }

  return NextResponse.json(article)
}

// PUT - Update article
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.EDITOR)
  if (guard.response) return guard.response

  const { id } = await params

  try {
    const body = await request.json()
    const data = articleUpdateSchema.parse(body)

    // Get current article to check status change
    const currentArticle = await prisma.article.findUnique({ where: { id } })
    if (!currentArticle) {
      return NextResponse.json({ error: 'Article not found' }, { status: 404 })
    }

    // Prepare update data
    const updateData: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(data)) {
      if (key === 'eventIds') continue // Handle separately
      if (value === '') {
        updateData[key] = null
      } else if (value !== undefined) {
        updateData[key] = value
      }
    }

    // Set publishedAt if status changes to PUBLISHED
    if (data.status === 'PUBLISHED' && currentArticle.status !== 'PUBLISHED') {
      updateData.publishedAt = new Date()
    }

    // Update article with event connections
    const article = await prisma.article.update({
      where: { id },
      data: {
        ...updateData,
        events: data.eventIds !== undefined ? {
          deleteMany: {},
          create: data.eventIds.map(eventId => ({ eventId }))
        } : undefined,
      },
      include: {
        events: { include: { event: { select: { id: true, title: true } } } }
      }
    })

    await revalidateInhalte()
    if (oeffentlichBetroffen(currentArticle.status, article.status)) {
      // Sprachen von vorher und nachher: Fällt die englische Fassung weg,
      // soll auch die englische Adresse neu gelesen werden.
      const sprachen = new Set([
        ...transformArticle(currentArticle).availableLocales,
        ...transformArticle(article).availableLocales,
      ])
      meldeImHintergrund(artikelPfade(article.slug, [...sprachen]))
    }
    return NextResponse.json(article)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 })
    }
    console.error('Error updating article:', error)
    return NextResponse.json({ error: 'Failed to update article' }, { status: 500 })
  }
}

// DELETE - Delete article
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.SUPER_ADMIN)
  if (guard.response) return guard.response

  const { id } = await params

  try {
    const geloescht = await prisma.article.delete({ where: { id } })
    await revalidateInhalte()
    if (geloescht.status === 'PUBLISHED') {
      meldeImHintergrund(
        artikelPfade(geloescht.slug, transformArticle(geloescht).availableLocales)
      )
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting article:', error)
    return NextResponse.json({ error: 'Failed to delete article' }, { status: 500 })
  }
}
