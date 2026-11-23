import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Film } from 'lucide-react'
import { dateLabel, externalUrl, offset, sentence } from '../../shared/presentation'
import type { ScanSummary } from './api'
import { isRanking, recordingTitle, scanStatusLabel, youtubeVideoId } from './presentation'
import { Button } from '@/components/ui/button'

const youtubeThumbnailHost = 'https://i.ytimg.com'
const validYoutubeId = /^[A-Za-z0-9_-]{11}$/
const twitchHosts = new Set(['www.twitch.tv', 'twitch.tv'])
const scanTones: Record<string, string> = { queued: 'wait', scanning: 'active', ready: 'live', partial: 'wait', failed: 'alert' }

function RecordingThumbnail({ src }: { src: string | undefined }) {
  const [unavailable, setUnavailable] = useState(false)
  return <span className="grid aspect-video w-full place-items-center overflow-hidden rounded-md border border-line bg-ground">
    {src && !unavailable
      ? <img className="aspect-video w-full object-cover" alt="" src={src} loading="lazy" decoding="async"
        referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
      : <Film className="size-7 text-muted-foreground" aria-hidden="true" />}
  </span>
}

function RecordingLibraryRow({ scan }: { scan: ScanSummary }) {
  const title = recordingTitle(scan)
  const source = externalUrl(scan.url)
  const youtubeId = source ? youtubeVideoId(source) : undefined
  const thumbnail = youtubeId && validYoutubeId.test(youtubeId) ? `${youtubeThumbnailHost}/vi/${youtubeId}/mqdefault.jpg` : undefined
  const provider = youtubeId ? 'YouTube' : source && twitchHosts.has(new URL(source).hostname) ? 'Twitch' : undefined
  const duration = scan.duration_ms ? offset(scan.duration_ms) : undefined
  const metadata = [scan.name && scan.creator, provider, duration].filter(Boolean).join(' · ')
  const scanEnd = scan.scan_end_ms
  const showProgress = scan.state === 'scanning' && scanEnd !== null && scanEnd > 0 && !isRanking(scan)
  const scanLabel = scan.state === 'partial' ? 'Partial coverage' : scanStatusLabel(scan) ?? sentence(scan.state)

  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(9rem,0.3fr)_auto] lg:gap-x-6">
      <Link className="group col-span-full grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 rounded-md sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4 lg:col-span-1"
        to={`/recordings/${encodeURIComponent(scan.id)}`}>
        <RecordingThumbnail key={thumbnail} src={thumbnail} />
        <div className="min-w-0">
          <h2 className="text-base leading-snug font-medium wrap-anywhere group-hover:underline group-hover:underline-offset-4 sm:text-lg">{title}</h2>
          {metadata && <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">{metadata}</p>}
          <time className="mt-1 block text-xs text-muted-foreground" dateTime={scan.created_at}>{dateLabel(scan.created_at)}</time>
        </div>
      </Link>
      <div className="grid min-w-0 gap-1">
        <p className="text-sm font-medium tabular-nums">{scan.candidate_count} {scan.candidate_count === 1 ? 'moment' : 'moments'}</p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="status-dot shrink-0" data-tone={scanTones[scan.state] ?? 'neutral'} aria-hidden="true" />{scanLabel}
        </p>
        {showProgress && <progress className="mt-1 h-1 w-full max-w-36 accent-primary" aria-label={`Scan progress for ${title}`}
          value={Math.min(scan.scanned_through_ms, scanEnd)} max={scanEnd} />}
        {scan.state === 'partial' && scan.scanned_through_ms > 0 &&
          <p className="text-xs text-muted-foreground">Scanned through {offset(scan.scanned_through_ms)}</p>}
      </div>
      {source && <Button className="justify-self-end" asChild variant="outline" size="sm">
        <a href={source} target="_blank" rel="noreferrer" aria-label={`Original video for ${title}`}>Original video <ArrowUpRight aria-hidden="true" /></a>
      </Button>}
    </li>
  )
}

export function RecordingLibrary({ scans }: { scans: ScanSummary[] }) {
  return <ul className="divide-y divide-line rounded-lg border border-line bg-panel" aria-label="Scanned recordings">
    {scans.map(scan => <RecordingLibraryRow key={scan.id} scan={scan} />)}
  </ul>
}
