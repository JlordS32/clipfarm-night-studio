import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { artifactUrl, clipCardRevision, clipCompleteState, type Clip } from './api'
import { clipLink, clipTitle, revisionNumber } from './presentation'

const layoutNames: Record<string, string> = {
  react: 'Facecam + gameplay',
  fill: 'Gameplay crop',
  blur: 'Blurred background',
}
const previewMargin = '160px'
const previewStart = '#t=0.1'

function clipStatus(clip: Clip) {
  if (clip.approved_revision_id === clip.current_revision_id) return { text: 'Approved', tone: 'live' }
  if (clip.disposition === 'reject') return { text: 'Rejected', tone: 'neutral' }
  if (clip.disposition === 'changes_requested') return { text: 'Changes requested', tone: 'neutral' }
  if (clip.state === clipCompleteState) return { text: 'Needs review', tone: 'wait' }
  if (clip.state === 'running') return { text: clip.assessment ? 'Running' : 'Assessing', tone: 'active' }
  const state = clip.state.replaceAll('_', ' ')
  return { text: state.charAt(0).toUpperCase() + state.slice(1), tone: 'neutral' }
}

export function ClipCard({ clip }: { clip: Clip }) {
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
  const detail = useQuery({ ...clipCardRevision(clip), enabled: nearViewport })
  const revision = detail.data?.revision
  const format = clip.decision?.layout ?? detail.data?.decision?.layout
  const metadata = [revision != null ? `Rev ${revisionNumber(revision)}` : '', format ? layoutNames[format] : ''].filter(Boolean)
  const media = clip.artifact_id ?? detail.data?.artifact_id
  const status = clipStatus(clip)

  return (
    <li ref={card}>
      <Link className="block h-full overflow-hidden rounded-lg border border-line bg-panel hover:border-line-hover" to={clipLink(clip)}>
        <div className="relative isolate aspect-video overflow-hidden bg-ground">
          {nearViewport && <Thumbnail key={media} media={media} duration={clip.technical?.duration_ms} pending={detail.isPending} />}
          <span className="absolute top-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-2 py-1 text-xs leading-4 font-medium text-white backdrop-blur-sm">
            <span className="status-dot" data-tone={status.tone} aria-hidden="true" />{status.text}
          </span>
        </div>
        <div className="px-3 py-2.5">
          <h3 className="truncate text-sm font-medium" title={clipTitle(clip)}>{clipTitle(clip)}</h3>
          {metadata.length > 0 && <p className="mt-0.5 truncate text-xs text-muted">{metadata.join(' · ')}</p>}
        </div>
      </Link>
    </li>
  )
}

function Thumbnail({ media, duration, pending }: { media?: string | null; duration?: number; pending: boolean }) {
  const [kind, setKind] = useState<'video' | 'image' | 'unavailable'>('video')
  const [decoded, setDecoded] = useState(false)
  const [seconds, setSeconds] = useState<number>()
  const secondsFromMetadata = duration === undefined ? undefined : duration / 1_000
  const url = media ? artifactUrl(media) : undefined
  const clipSeconds = seconds ?? secondsFromMetadata
  const frameClass = 'absolute inset-0 size-full object-contain'
  const badge = 'absolute right-2 bottom-2 inline-flex items-center gap-1 rounded border border-white/15 bg-black/80 px-1.5 py-0.5 font-mono text-[0.6875rem] text-white'
  return (
    <>
      {url && kind === 'video' && (
        <video className={frameClass} src={url + previewStart} preload="metadata" muted playsInline aria-hidden="true"
          onLoadedMetadata={(event) => {
            const length = event.currentTarget.duration
            if (Number.isFinite(length) && length > 0) setSeconds(length)
          }}
          onError={() => setKind('image')} />
      )}
      {url && kind === 'image' && <img className={frameClass} src={url} alt="" onLoad={() => setDecoded(true)} onError={() => setKind('unavailable')} />}
      {(!url && !pending || kind === 'unavailable') && (
        <div className="absolute inset-0 grid place-items-center text-xs text-muted">Preview unavailable</div>
      )}
      {url && kind === 'video' && <span className={badge}><span aria-hidden="true">▶</span>{clipSeconds !== undefined ? durationLabel(clipSeconds) : 'Video'}</span>}
      {kind === 'image' && decoded && <span className={badge}>
        <span aria-hidden="true" className="relative inline-block h-2.5 w-3 overflow-hidden rounded-[2px] border border-current after:absolute after:bottom-[-4px] after:left-[2px] after:size-2 after:rotate-45 after:border after:border-current" />Still
      </span>}
    </>
  )
}

function durationLabel(seconds: number) {
  const total = Math.floor(seconds)
  return [Math.floor(total / 60), total % 60].map((part) => String(part).padStart(2, '0')).join(':')
}
