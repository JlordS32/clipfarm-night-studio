import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { dateLabel, externalUrl, offset, sentence } from '../../shared/presentation'
import { platformNames, platformOf, youtubeThumbnail } from '../../shared/platform'
import { RecordingThumbnail } from '../../shared/recording-thumbnail'
import type { ScanSummary } from './api'
import { isRanking, recordingTitle, scanStatusLabel } from './presentation'
import { Button } from '@/components/ui/button'
import { Loading, Skeleton } from '../../shared/skeleton'
import { ProfileAvatar } from '../streamers'

const scanTones: Record<string, string> = { queued: 'wait', scanning: 'active', ready: 'live', partial: 'wait', failed: 'alert' }
type Profile = { name: string; avatar_url?: string | null }

function RecordingLibraryRow({ scan, profile, search }: { scan: ScanSummary; profile?: Profile; search: string }) {
  const title = recordingTitle(scan)
  const source = externalUrl(scan.url)
  const thumbnail = source ? youtubeThumbnail(source) : undefined
  const provider = source ? platformOf(source) : undefined
  const duration = scan.duration_ms ? offset(scan.duration_ms) : undefined
  const metadata = [provider && platformNames[provider], duration].filter(Boolean).join(' · ')
  const scanEnd = scan.scan_end_ms
  const showProgress = scan.state === 'scanning' && scanEnd !== null && scanEnd > 0 && !isRanking(scan)
  const scanLabel = scan.state === 'ready' ? 'Scan complete' : scan.state === 'partial' ? 'Partial coverage'
    : scanStatusLabel(scan) ?? sentence(scan.state)

  return (
    <li className="recording-library-row">
      <Link className="recording-library-item group"
        to={`/recordings/${encodeURIComponent(scan.id)}`} state={{ recordingsSearch: search }}>
        <RecordingThumbnail key={thumbnail} src={thumbnail} />
        <div className="min-w-0">
          <h2 className="font-medium wrap-anywhere group-hover:underline group-hover:underline-offset-4">{title}</h2>
          <p className="recording-library-meta">
            {scan.name && scan.creator && scan.creator !== title && <span>Source: {scan.creator}</span>}
            {metadata && <span>{metadata}</span>}
            <time dateTime={scan.created_at}>{dateLabel(scan.created_at)}</time>
          </p>
        </div>
      </Link>
      <div className="recording-library-streamer">
        {scan.profile_id ? (
          <Link to={`/streamers/${encodeURIComponent(scan.profile_id)}`} className="recording-profile-link">
            <ProfileAvatar name={profile?.name ?? 'Streamer'} url={profile?.avatar_url} compact />
            <span className="wrap-anywhere">{profile?.name ?? 'Linked streamer'}</span>
          </Link>
        ) : <span className="text-muted-foreground">Unassigned</span>}
      </div>
      <div className="recording-library-scan">
        <p className="flex items-center gap-2 text-muted-foreground">
          <span className="status-dot shrink-0" data-tone={scanTones[scan.state] ?? 'neutral'} aria-hidden="true" />{scanLabel}
        </p>
        <p className="tabular-nums">{scan.candidate_count} {scan.candidate_count === 1 ? 'moment' : 'moments'}</p>
        {showProgress && <progress className="mt-1 h-1 w-full max-w-36 accent-primary" aria-label={`Scan progress for ${title}`}
          value={Math.min(scan.scanned_through_ms, scanEnd)} max={scanEnd} />}
        {scan.state === 'partial' && scan.scanned_through_ms > 0 &&
          <p className="text-xs text-muted-foreground">Scanned through {offset(scan.scanned_through_ms)}</p>}
      </div>
      {source && <Button className="recording-library-source" asChild variant="ghost" size="icon-sm">
        <a href={source} target="_blank" rel="noreferrer" title="Original video" aria-label={`Original video for ${title}`}><ArrowUpRight aria-hidden="true" /></a>
      </Button>}
    </li>
  )
}

export function RecordingLibrary({ scans, profiles, search }: { scans: ScanSummary[]; profiles: ReadonlyMap<string, Profile>; search: string }) {
  return <div className="recording-library">
    <div className="recording-library-columns" aria-hidden="true"><span>Recording</span><span>Streamer</span><span>Scan</span></div>
    <ul className="divide-y divide-line" aria-label="Scanned recordings">
      {scans.map(scan => <RecordingLibraryRow key={scan.id} scan={scan} profile={scan.profile_id ? profiles.get(scan.profile_id) : undefined} search={search} />)}
    </ul>
  </div>
}

export function RecordingLibrarySkeleton({ count = 5, more = false }: { count?: number; more?: boolean }) {
  return <Loading label={more ? 'Loading more recordings…' : 'Loading recordings…'}>
    <div className="recording-library">
      {!more && <div className="recording-library-columns"><span>Recording</span><span>Streamer</span><span>Scan</span></div>}
      <ul className="divide-y divide-line">
        {Array.from({ length: count }, (_, index) => <li key={index} className="recording-library-row">
          <div className="recording-library-item">
            <Skeleton className="aspect-video" />
            <div className="grid gap-2"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-2.5 w-1/2" /></div>
          </div>
          <Skeleton className="h-3 w-4/5 max-w-24" /><Skeleton className="h-3 w-4/5 max-w-24" />
          <Skeleton className="size-6 justify-self-end" />
        </li>)}
      </ul>
    </div>
  </Loading>
}
