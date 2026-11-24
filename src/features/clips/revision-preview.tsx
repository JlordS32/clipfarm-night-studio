import { useState, type Ref } from 'react'
import { Skeleton } from '../../shared/skeleton'
import type { MediaPlayerInstance } from '@vidstack/react'
import { ChevronDown, Film } from 'lucide-react'
import { label, sentence } from '../../shared/presentation'
import { VideoPlayer } from '../../shared/media-player'
import { artifactUrl, type ClipDetail } from './api'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

type Revision = ClipDetail['revisions'][number]

// Why the editor kept the moment, how it judged the render, and the raw technical checks.
export function EditorialDetails({ revision, className }: { revision: Revision; className?: string }) {
  const { decision, assessment, technical } = revision
  if (!decision && !assessment && !Object.keys(technical ?? {}).length) return null
  return <div className={cn("grid gap-4", className)}>
    {decision && <div>
      <h3 className="font-medium">Editorial decision</h3>
      <p className="text-sm text-muted-foreground">{[decision.disposition && sentence(decision.disposition), decision.layout && sentence(label(decision.layout))].filter(Boolean).join(' · ') || 'No decision recorded'}</p>
      {decision.reason && <p className="mt-1 max-w-prose text-sm leading-relaxed">{decision.reason}</p>}
    </div>}
    {assessment && <div>
      <h3 className="font-medium">Assessment</h3>
      {assessment.outcome && <p className="text-sm text-muted-foreground">{sentence(assessment.outcome)}</p>}
      {assessment.reason && <p className="mt-1 max-w-prose text-sm leading-relaxed">{assessment.reason}</p>}
    </div>}
    {technical && Object.keys(technical).length > 0 && <Collapsible>
      <CollapsibleTrigger className="clip-disclosure group">Technical checks
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 text-sm">
          {Object.entries(technical).map(([key, value]) => <div className="contents" key={key}>
            <dt className="text-muted-foreground">{sentence(key)}</dt>
            <dd className="wrap-anywhere tabular-nums">{technicalValue(key, value)}</dd>
          </div>)}
        </dl>
      </CollapsibleContent>
    </Collapsible>}
  </div>
}

function technicalValue(key: string, value: unknown) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number' && key.endsWith('_ms')) return `${(value / 1000).toFixed(1)} s`
  if (typeof value === 'number' || typeof value === 'string') return String(value)
  return JSON.stringify(value)
}

export function ClipVideo({ id, title = 'Opened clip render', onReady, playerRef }: {
  id: string; title?: string; onReady?: (ready: boolean) => void; playerRef?: Ref<MediaPlayerInstance>
}) {
  const [format, setFormat] = useState<'video' | 'image' | 'unavailable'>('video')
  const [attempt, setAttempt] = useState(0)
  const [mediaReady, setMediaReady] = useState(false)
  return (
    <figure className="clip-video relative">
      {format === 'video' && <VideoPlayer key={attempt} className="clip-video-player" playerRef={playerRef} aspectRatio="9/16" source={{ file: artifactUrl(id) }}
        title={title} onReady={() => { setMediaReady(true); onReady?.(true) }}
        onFailed={() => { setMediaReady(false); setFormat('image'); onReady?.(false) }} />}
      {format === 'image' && <img className="clip-video-still" src={artifactUrl(id)} alt="Opened still frame"
        onLoad={() => setMediaReady(true)} onError={() => setFormat('unavailable')} />}
      {format !== 'unavailable' && !mediaReady && <Skeleton className="clip-video-player pointer-events-none absolute z-10 aspect-[9/16] max-h-full" />}
      {format === 'unavailable' && <figcaption className="clip-video-player grid aspect-[9/16] content-center justify-items-center gap-2 rounded-md border border-line bg-panel p-4 text-center text-sm" role="alert">
        <Film className="size-5 text-muted-foreground" aria-hidden="true" />
        <p className="font-medium">Preview unavailable</p>
        <Button variant="ghost" size="sm" type="button" onClick={() => {
          setFormat('video')
          setMediaReady(false)
          setAttempt((value) => value + 1)
        }}>Retry playback</Button>
      </figcaption>}
    </figure>
  )
}
