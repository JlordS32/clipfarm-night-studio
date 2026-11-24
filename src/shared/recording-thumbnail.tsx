import { useState } from 'react'
import { Film } from 'lucide-react'

export function RecordingThumbnail({ src }: { src: string | undefined }) {
  const [unavailable, setUnavailable] = useState(false)
  return <span className="grid aspect-video w-full place-items-center overflow-hidden rounded-md border border-line bg-ground">
    {src && !unavailable
      ? <img className="aspect-video w-full object-cover" alt="" src={src} loading="lazy" decoding="async"
        referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
      : <span role={unavailable ? 'img' : undefined} aria-label={unavailable ? 'Thumbnail unavailable' : undefined}
        title={unavailable ? 'Thumbnail unavailable' : undefined}><Film className="size-7 text-muted-foreground" aria-hidden="true" /></span>}
  </span>
}
