/** Alle Preise, die gerade verkauft werden, für die Preisliste auf /training. */

import type { CourseArea, ProductType } from '@prisma/client'
import type { Db } from './db'

export interface Preis {
  id: string
  type: ProductType
  name: string
  priceCent: number
  area: CourseArea | null
}

/** Vom Ausprobieren zum Dranbleiben. */
const FOLGE: Record<ProductType, number> = { SCHNUPPER: 0, EINZEL: 1, KARTE: 2, ABO: 3 }

export async function ladePreisliste(d: Db): Promise<Preis[]> {
  const preise = await d.product.findMany({
    where: { active: true },
    select: { id: true, type: true, name: true, priceCent: true, area: true },
  })
  return preise.sort((a, b) => FOLGE[a.type] - FOLGE[b.type] || a.priceCent - b.priceCent)
}
