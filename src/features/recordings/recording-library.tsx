import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { dateLabel, externalUrl, offset, sentence } from '../../shared/presentation'
import { platformNames, platformOf, recordingThumbnail } from '../../shared/platform'
import { RecordingThumbnail } from '../../shared/recording-thumbnail'
import type { ScanSummary } from './api'
import { isRanking, recordingTitle, scanStatusLabel } from './presentation'
import { Button } from '@/components/ui/button'
import { Loading, Skeleton } from '../../shared/skeleton'
import { ProfileAvatar } from '../streamers'

type Profile = { name: string; avatar_url?: string | null }
// Shown under the moment count only while a scan is not simply complete.
const scanNotes: Record<string, string> = { queued: 'Waiting for the scanner', partial: 'Gaps in coverage', failed: 'Scan failed' }

// How much of the recording the scanner has covered, as a share of its length.
function coverage(scan: ScanSummary) {
  const end = scan.scan_end_ms ?? scan.duration_ms
  if (scan.state === 'ready') return 1
  if (!end) return 0
  return Math.min(1, scan.scanned_through_ms / end)
}

function RecordingLibraryRow({ scan, profile, search }: { scan: ScanSummary; profile?: Profile; search: string }) {
  const title = recordingTitle(scan)
  const source = externalUrl(scan.url)
  const thumbnail = recordingThumbnail(scan)
  const provider = source ? platformOf(source) : undefined
  const scanned = coverage(scan)
  const scanning = scan.state === 'scanning'
  const ranking = isRanking(scan)
  const note = scanning
    ? ranking ? 'Ranking moments' : `Scanning · ${Math.floor(scanned * 100)}%`
    : scanNotes[scan.state] ?? (scan.state === 'ready' ? undefined : scanStatusLabel(scan) ?? sentence(scan.state))

  return (
    <li className="recording-library-row" data-state={scan.state}>
      <Link className="recording-library-item group"
        to={`/recordings/${encodeURIComponent(scan.id)}`} state={{ recordingsSearch: search }}>
        <span className="recording-library-still">
          <RecordingThumbnail key={thumbnail} src={thumbnail} />
          {/* Read after the title, in the meta line, so the link's name starts with the recording's title. */}
          {scan.duration_ms ? <span className="recording-library-length" aria-hidden="true">{offset(scan.duration_ms)}</span> : null}
        </span>
        <span className="min-w-0">
          <span className="recording-library-title">{title}</span>
          <span className="recording-library-meta">
            {[provider && platformNames[provider], dateLabel(scan.created_at)].filter(Boolean).join(' · ')}
            {scan.duration_ms ? <span className="sr-only">, {offset(scan.duration_ms)} long</span> : null}
          </span>
        </span>
      </Link>
      <div className="recording-library-streamer">
        {scan.profile_id ? (
          <Link to={`/streamers/${encodeURIComponent(scan.profile_id)}`} className="recording-profile-link">
            <ProfileAvatar name={profile?.name ?? 'Streamer'} url={profile?.avatar_url} compact />
            <span className="truncate">{profile?.name ?? 'Linked streamer'}</span>
          </Link>
        ) : <span className="text-muted-foreground">Unassigned</span>}
      </div>
      <div className="recording-library-scan">
        <p><span className="recording-library-count">{scan.candidate_count}</span> {scan.candidate_count === 1 ? 'moment' : 'moments'}</p>
        {scanning && !ranking
          ? <span className="recording-library-coverage" role="progressbar" aria-label={`Scan progress for ${title}`}
            aria-valuenow={Math.round(scanned * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${scanned * 100}%` }} /></span>
          // A complete scan needs no bar; only coverage that falls short is worth seeing.
          : scan.state !== 'ready' && <span className="recording-library-coverage" aria-hidden="true"><span style={{ width: `${scanned * 100}%` }} /></span>}
        {note && <p className="recording-library-note">{note}</p>}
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
