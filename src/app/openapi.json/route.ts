/**
 * OpenAPI-Beschreibung der öffentlichen Events-Schnittstelle
 *
 * Beschreibt, was src/app/api/events/route.ts tatsächlich liefert. Das Schema
 * folgt EventData aus src/lib/db-data.ts. Kommt dort ein Feld dazu, gehört es
 * auch hierher, sonst weiss ein Agent nichts davon.
 *
 * Verlinkt aus dem API-Katalog (/.well-known/api-catalog) und der llms.txt.
 */

import { SITE_URL } from '@/lib/seo'

export const dynamic = 'force-static'

const nullbarerText = { type: ['string', 'null'] }

const event = {
  type: 'object',
  required: [
    'id',
    'slug',
    'title',
    'description',
    'date',
    'location',
    'category',
    'featured',
    'soldOut',
    'highlights',
  ],
  properties: {
    id: { type: 'string' },
    slug: {
      type: 'string',
      description: `Teil der Detailseite: ${SITE_URL}/de/events/{slug} bzw. /en/events/{slug}`,
    },
    title: { type: 'string' },
    subtitle: nullbarerText,
    description: { type: 'string', description: 'Beschreibung in Markdown' },
    date: { type: 'string', format: 'date-time', description: 'Kalendertag des Beginns' },
    endDate: {
      type: ['string', 'null'],
      format: 'date-time',
      description: 'Letzter Tag bei mehrtägigen Terminen',
    },
    time: { ...nullbarerText, description: 'Beginn, in der Regel als HH:MM, Ortszeit München' },
    endTime: { ...nullbarerText, description: 'Ende als HH:MM' },
    location: { type: 'string' },
    category: { type: 'string' },
    ticketUrl: { ...nullbarerText, description: 'Ticket-Link oder mailto-Adresse für Reservierungen' },
    price: { ...nullbarerText, description: 'Preis als Freitext' },
    trailerUrl: nullbarerText,
    imageUrl: nullbarerText,
    featured: { type: 'boolean' },
    soldOut: { type: 'boolean', description: 'Ausverkauft' },
    highlights: { type: 'array', items: { type: 'string' } },
  },
}

const beschreibung = {
  openapi: '3.1.0',
  info: {
    title: 'Pepe Dome Events',
    version: '1.0.0',
    description:
      'Veröffentlichte Veranstaltungen im Pepe Dome, Ostpark München. Nur lesend, ohne Anmeldung.',
  },
  servers: [{ url: SITE_URL }],
  paths: {
    '/api/events': {
      get: {
        operationId: 'listEvents',
        summary: 'Veröffentlichte Events',
        description:
          'Ohne year und month: alle veröffentlichten Events, auch vergangene, nach Beginn sortiert. Mit year und month: nur die Events, die in diesem Monat stattfinden.',
        parameters: [
          {
            name: 'year',
            in: 'query',
            required: false,
            description: 'Jahr, nur zusammen mit month',
            schema: { type: 'integer', example: 2026 },
          },
          {
            name: 'month',
            in: 'query',
            required: false,
            description: 'Monat 1 bis 12, nur zusammen mit year',
            schema: { type: 'integer', minimum: 1, maximum: 12, example: 12 },
          },
          {
            name: 'locale',
            in: 'query',
            required: false,
            description: 'Sprache der Texte. Fehlt eine Übersetzung, kommt der deutsche Text.',
            schema: { type: 'string', enum: ['de', 'en'], default: 'de' },
          },
        ],
        responses: {
          '200': {
            description: 'Liste der Events',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
              },
            },
          },
          '500': {
            description: 'Datenbank nicht erreichbar',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { error: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    },
  },
  components: { schemas: { Event: event } },
}

export function GET() {
  return new Response(JSON.stringify(beschreibung, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  })
}
