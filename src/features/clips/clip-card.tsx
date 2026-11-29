import { useContext, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Clock3 } from 'lucide-react'
import { PlatformMark } from '../../shared/platform-mark'
import { Skeleton } from '../../shared/skeleton'
import { BackendUnavailableContext } from '../../shared/backend-status'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Check, Film } from 'lucide-react'
import { artifactUrl, clipCardRevision, type Clip } from './api'
import { clipLink, clipStatus, clipTitle, layoutNames, revisionNumber } from './presentation'

const previewMargin = '160px'
const previewStart = '#t=0.1'

// A gallery poster's part in a multi-selection: while selecting, a click on the poster toggles it instead of opening it.
export type PosterSelection = { selecting: boolean; checked: boolean; toggle: (event: MouseEvent) => void }

const platformLabels = { youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram' } as const

// A clip as a list row that selects it, or as a poster that links to its page.
export function ClipCard({ clip, select, selected = false, poster = false, showStatus = true, gallerySearch, selection }: {
  clip: Clip; select?: () => void; selected?: boolean; poster?: boolean; showStatus?: boolean
  gallerySearch?: string; selection?: PosterSelection
}) {
  const card = useRef<HTMLLIElement>(null)
  const [nearViewport, setNearViewport] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const element = card.current
    if (nearViewport || !element) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNearViewport(true)
        observer.disconnect()
      }
    }, { rootMargin: previewMargin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [nearViewport])
  const detail = useQuery({ ...clipCardRevision(clip), enabled: nearViewport && (!poster || !clip.artifact_id) })
  const revision = detail.data?.revision
  const format = clip.decision?.layout ?? detail.data?.decision?.layout
  const metadata = [revision != null ? `Rev ${revisionNumber(revision)}` : '', format ? layoutNames[format] : ''].filter(Boolean)
  const media = clip.artifact_id ?? detail.data?.artifact_id
  const status = clipStatus(clip)

  const frame = <div className="clip-frame">
    <Thumbnail key={media} media={nearViewport ? media : undefined} duration={clip.technical?.duration_ms}
      pending={!nearViewport || detail.isPending} poster={poster} />
  </div>
  const state = <span className="clip-status"><i className="status-dot" data-tone={status.tone} />{status.text}</span>
  const publishedOn = clip.published_on ?? (clip.published ? ['youtube' as const] : [])
  // Where the clip is live, on the frame itself so a glance down the gallery shows it; a clock while one is on its way.
  const posts = (publishedOn.length > 0 || clip.publishing) && <span className="clip-posts"
    aria-label={[publishedOn.length ? `Published on ${publishedOn.map((provider) => platformLabels[provider]).join(', ')}` : '', clip.publishing ? 'An upload is on its way' : ''].filter(Boolean).join('. ')}>
    {publishedOn.map((provider) => <PlatformMark key={provider} platform={provider} size={14} />)}
    {clip.publishing && <Clock3 className="size-3.5" aria-hidden="true" />}
  </span>
  if (poster) {
    return <li ref={card} data-gallery-clip={gallerySearch === undefined ? undefined : clip.run_id}
      data-selecting={selection?.selecting || undefined} data-checked={selection?.checked || undefined}>
      <Link className="clip-poster" to={clipLink(clip)}
      state={gallerySearch === undefined ? undefined : { gallerySearch }}
      onClick={selection?.selecting ? (event) => { event.preventDefault(); selection.toggle(event) } : undefined}><span className="clip-poster-frame">{frame}{posts}</span><span className="clip-caption">
      {state}<strong>{clipTitle(clip)}</strong>
    </span></Link>
      {selection && <button type="button" role="checkbox" className="gallery-check" aria-checked={selection.checked}
        aria-label={`Select ${clipTitle(clip)}`} onClick={selection.toggle}><Check aria-hidden="true" /></button>}
    </li>
  }
  return <li ref={card}><button className="clip-row" type="button" aria-pressed={selected} onClick={select}>{frame}<span className="clip-caption">
    <strong>{clipTitle(clip)}</strong>{showStatus && state}{metadata.length > 0 && <small>{metadata.join(' · ')}</small>}
  </span></button></li>
}

export type ClipMoment = { label: string; select: () => void }

// A compact clip row for a recording: a small portrait frame, the title, its review state and the moment it came from.
export function ClipMomentRow({ clip, moment }: { clip: Clip; moment?: ClipMoment }) {
  const status = clipStatus(clip)
  const seconds = clip.technical?.duration_ms === undefined ? undefined : clip.technical.duration_ms / 1_000
  return <li className="clip-moment-row">
    <Link className="clip-moment-frame" to={clipLink(clip)} aria-label={`Open ${clipTitle(clip)}`}>
      {clip.artifact_id && <Thumbnail media={clip.artifact_id} pending={false} bare />}
    </Link>
    <div className="grid min-w-0 content-start gap-1">
      <Link className="line-clamp-2 font-medium leading-snug hover:underline underline-offset-4" to={clipLink(clip)}>{clipTitle(clip)}</Link>
      <span className="clip-status text-xs text-muted-foreground"><i className="status-dot" data-tone={status.tone} />{status.text}{seconds !== undefined && <span className="tabular-nums"> · {durationLabel(seconds)}</span>}</span>
      {moment && <button type="button" className="justify-self-start text-xs text-muted-foreground tabular-nums hover:text-ink" onClick={moment.select}>Moment {moment.label}</button>}
    </div>
  </li>
}

export function ClipPosters({ clips }: { clips: Clip[] }) {
  return <ul className="clip-posters">{clips.map(clip => <ClipCard key={clip.run_id} clip={clip} poster />)}</ul>
}

function Thumbnail({ media, duration, pending, bare = false, poster = false }: {
  media?: string | null; duration?: number; pending: boolean; bare?: boolean; poster?: boolean
}) {
  const backendUnavailable = useContext(BackendUnavailableContext)
  const [kind, setKind] = useState<'video' | 'image' | 'unavailable'>('video')
  const [decoded, setDecoded] = useState(false)
  const [seconds, setSeconds] = useState<number>()
  const secondsFromMetadata = duration === undefined ? undefined : duration / 1_000
  const url = media ? artifactUrl(media) : undefined
  const clipSeconds = seconds ?? secondsFromMetadata
  const frameClass = 'absolute inset-0 size-full object-contain'
  const badge = 'absolute right-2 bottom-2 inline-flex items-center gap-1 rounded border border-white/15 bg-black/80 px-1.5 py-0.5 font-mono text-[0.6875rem] text-white'
  const loading = url ? kind !== 'unavailable' && !decoded : pending
  return (
    <>
      {loading && <div className="pointer-events-none absolute inset-0 z-10"><Skeleton className="size-full" /></div>}
      {url && kind === 'video' && (
        <video className={frameClass} src={url + previewStart} preload="auto" muted playsInline aria-hidden="true"
          onLoadedMetadata={(event) => {
            const length = event.currentTarget.duration
            if (Number.isFinite(length) && length > 0) setSeconds(length)
          }}
          onLoadedData={() => setDecoded(true)}
          onCanPlay={() => setDecoded(true)}
          onError={() => {
            setDecoded(false)
            setKind('image')
          }} />
      )}
      {url && kind === 'image' && <img className={frameClass} src={url} alt="" onLoad={() => setDecoded(true)} onError={() => setKind('unavailable')} />}
      {(!url && !pending || kind === 'unavailable') && (
        <div className="absolute inset-0 grid content-center justify-items-center gap-2 bg-panel px-1 text-center text-xs text-muted-foreground" title="Preview unavailable">
          <Film className={bare ? 'size-3.5' : 'size-5'} aria-hidden="true" />
          <span className={poster && !backendUnavailable ? undefined : 'sr-only'}>Preview unavailable</span>
        </div>
      )}
      {!bare && url && kind === 'video' && decoded && <span className={badge}><span aria-hidden="true">▶</span>{clipSeconds !== undefined ? durationLabel(clipSeconds) : 'Video'}</span>}
      {!bare && kind === 'image' && decoded && <span className={badge}>
        <span aria-hidden="true" className="relative inline-block h-2.5 w-3 overflow-hidden rounded-[2px] border border-current after:absolute after:bottom-[-4px] after:left-[2px] after:size-2 after:rotate-45 after:border after:border-current" />Still
      </span>}
    </>
  )
}

function durationLabel(seconds: number) {
  const total = Math.floor(seconds)
  return [Math.floor(total / 60), total % 60].map((part) => String(part).padStart(2, '0')).join(':')
}
