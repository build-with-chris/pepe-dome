'use client'

import Image from 'next/image'
import { useState } from 'react'

/**
 * Ein Film statt vier. Er lädt erst auf Klick: Die Datei hat gut 7 MB und lief
 * vorher bei jedem Desktop-Besuch als Hintergrund mit.
 */
export default function DomeFilm({ play, posterAlt }: { play: string; posterAlt: string }) {
  const [laeuft, setLaeuft] = useState(false)

  return (
    <div className="relative aspect-video overflow-hidden bg-black lg:rounded-2xl">
      {laeuft ? (
        // Die Datei hat keine Tonspur, Untertitel braucht sie deshalb nicht.
        <video
          src="/videos/PepeDome-Atmosphaere.mp4"
          className="absolute inset-0 h-full w-full"
          controls
          autoPlay
          muted
          playsInline
        />
      ) : (
        <button
          type="button"
          onClick={() => setLaeuft(true)}
          className="group absolute inset-0 h-full w-full cursor-pointer"
        >
          <Image
            src="/images/posters/dome-von-oben.webp"
            alt={posterAlt}
            fill
            sizes="(max-width: 1023px) 100vw, 60vw"
            className="object-cover"
          />
          <span className="absolute bottom-5 left-5 inline-flex min-h-12 items-center gap-3 rounded-full bg-white px-6 font-bold text-[#0b1b2b] group-hover:bg-[#f7cf78]">
            <svg aria-hidden="true" viewBox="0 0 12 14" className="h-3.5 w-3 fill-current">
              <path d="M0 0v14l12-7z" />
            </svg>
            {play}
          </span>
        </button>
      )}
    </div>
  )
}
