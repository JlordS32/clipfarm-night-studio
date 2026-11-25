import { useId, useState } from 'react'
import { Loading, Skeleton, SkeletonRows } from '../../shared/skeleton'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useParams, useNavigate } from 'react-router'
import { ApiError } from '../../shared/api'
import { clipLayoutPreference, layoutFallbackHint, type ClipLayoutPreference } from '../../shared/clip-layout'
import { useLayoutOptions } from '../layouts'
import { RecordingClips } from '../clips'
import { CommandError, QueryError, ReadNotice } from '../../shared/feedback'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { EditorVerdict } from '../../shared/editor-verdict'
import { externalUrl, label, offset, sentence } from '../../shared/presentation'
import { activeScanStates, cancelScan, maximumNameLength, rescanScan, maximumPicks, pickCandidates, renameScan, scanQuery, setRecordingLayout, type Candidate, type PickResult, type ScanDetail } from './api'
import { setRecordingStreamer, streamersQuery } from '../streamers'
import { MomentTimeline } from './moment-timeline'
import { RescanDialog } from './rescan-dialog'
import { MomentPlayer } from './player'
import { WebcamBoxPanel } from './webcam-box'
import { isRanking, orderMoments, production, recordingTitle, scanStatusLabel, signalsAgree, type Tone } from './presentation'
import { ScanSignals } from './detection-evidence'
import { SignalMeters, WhyThisMoment } from './moment-evidence'
import { momentReason, relativeScore } from './signal-readings'
import { SignalLanes } from './signal-lanes'
import { useToast } from '../../shared/use-toast'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { DeleteButton } from '../storage'

const pickLabels: Record<string, string> = {
  failed: 'Could not queue this moment. Select it again.',
  deleted: 'Its clip job was deleted.',
}
const staleMomentMessage = 'This moment was re-ranked, pick it again.'

function RecordingStreamer({ scan }: { scan: ScanDetail }) {
  const cache = useQueryClient()
  const notify = useToast()
  const streamers = useQuery(streamersQuery)
  const assign = useMutation({
    mutationFn: (profileId: string | null) => setRecordingStreamer(scan.id, profileId),
    onSuccess: () => {
      notify({ text: 'Streamer updated' })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void cache.invalidateQueries({ queryKey: ['streamers'] })
      void cache.invalidateQueries({ queryKey: ['runs'] })
    },
  })
  const options = [
    { value: '', label: 'No streamer' },
    ...(streamers.data ?? []).map((profile) => ({ value: profile.id, label: profile.name })),
  ]
  const value = scan.profile_id ?? ''
  if (value && !options.some((option) => option.value === value)) {
    options.push({ value, label: scan.creator ?? 'Selected streamer' })
  }
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Streamer</span>
      <Select compact aria-label="Streamer" className="mt-0 max-w-56" value={value} options={options}
        disabled={assign.isPending} onChange={(id) => assign.mutate(id || null)} />
      <CommandError error={assign.error} />
      <ReadNotice query={streamers} what="streamer choices" />
    </label>
  )
}

function StatusPill({ text, tone }: { text: string; tone: Tone }) {
  return <Badge variant="outline" className="gap-1.5 border-line px-2 py-0.5 text-xs font-normal text-muted-foreground">
    <span className="status-dot" data-tone={tone} aria-hidden="true" />{text}
  </Badge>
}

function RecordingName({ scanId, name, title }: { scanId: string; name: string | null | undefined; title: string }) {
  const [editing, setEditing] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const rename = useMutation({
    mutationFn: (value: string | null) => renameScan(scanId, value),
    onSuccess: () => {
      notify({ text: 'Recording renamed' })
      setEditing(false)
      void cache.invalidateQueries({ queryKey: ['scans'] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    rename.mutate(value || null)
  }

  if (!editing) {
    return <div className="flex flex-wrap items-baseline gap-x-3">
      <h1 className="text-3xl font-medium tracking-tight">{title}</h1>
      <button type="button" className="text-sm text-muted-foreground hover:text-ink" onClick={() => setEditing(true)}>Rename</button>
    </div>
  }
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={submit} aria-label="Rename recording">
      <Input className="w-full max-w-md text-lg" name="name" aria-label="Recording name" defaultValue={name ?? ''}
        maxLength={maximumNameLength} placeholder="Leave blank to use the creator's name" autoFocus />
      <Button type="submit" disabled={rename.isPending}>{rename.isPending ? 'Saving…' : 'Save'}</Button>
      <Button variant="outline" type="button" disabled={rename.isPending} onClick={() => { setEditing(false); rename.reset() }}>Cancel</Button>
      <CommandError error={rename.error} />
    </form>
  )
}

export function RecordingPage() {
  const { scanId } = useParams()
  return scanId ? <RecordingDetail key={scanId} scanId={scanId} /> : null
}

function RecordingDetail({ scanId }: { scanId: string }) {
  const [selection, setSelection] = useState<{ fused: boolean; ids: number[] }>()
  const [byTime, setByTime] = useState(false)
  const [playing, setPlaying] = useState<number>()
  const playerId = useId()
  const cache = useQueryClient()
  const notify = useToast()
  const navigate = useNavigate()
  const scanOptions = scanQuery(scanId)
  const query = useQuery(scanOptions)
  const scan = query.data
  const fused = scan?.signals != null
  const ranked = scan?.candidates.some((item) => item.score != null) ?? false
  const moments = scan ? orderMoments(scan.candidates, byTime || !ranked) : []
  const available = moments.filter((item) => item.state === 'available')
  const selected = selection?.fused === fused ? selection.ids.filter((id) => available.some((item) => item.id === id)) : []
  const select = (ids: number[]) => setSelection({ fused, ids })
  const picked = scan?.candidates.filter((item) => item.state !== 'available') ?? []
  const ready = picked.filter((item) => production(item)?.clipReady).length
  const active = moments.find((item) => item.id === playing) ?? moments[0]
  const rankOrder = scan ? orderMoments(scan.candidates.filter((item) => item.score != null), false) : []
  const rank = rankOrder.findIndex((item) => item.id === active?.id) + 1
  const bestScore = rankOrder[0]?.score ?? 0
  const update = () => Promise.all([
    cache.invalidateQueries({ queryKey: ['scans'] }),
    cache.invalidateQueries({ queryKey: ['clips'] }),
  ])
  const picks = useMutation({
    mutationFn: async (ids: number[]) => {
      const latest = (await query.refetch({ throwOnError: true })).data
      const currentIds = new Set(latest?.candidates.map((item) => item.id))
      const current = ids.filter((id) => currentIds.has(id))
      const stale = ids.filter((id) => !currentIds.has(id)).map((id): PickResult => ({ candidate_id: id, status: 'unknown' }))
      const submitted = current.length ? await pickCandidates(scanId, current) : { results: [] }
      return { results: [...submitted.results, ...stale] }
    },
    onSuccess: (result) => {
      setSelection(undefined)
      const queued = result.results.filter((item) => item.run_id).length
      if (queued > 0) notify({ text: `${queued} clip${queued === 1 ? '' : 's'} queued for production`, tone: 'info' })
    },
    onSettled: update,
  })
  const cancel = useMutation({
    mutationFn: async () => {
      const latest = (await query.refetch({ throwOnError: true })).data
      if (!latest || !activeScanStates.has(latest.state)) throw new ApiError(409)
      return cancelScan(scanId)
    },
    onSuccess: () => notify({ text: 'Scan stopped', tone: 'info' }),
    onSettled: update,
  })
  const rescan = useMutation({
    mutationFn: (model?: string) => rescanScan(scanId, model),
    onSuccess: () => notify({ text: 'Rescan queued. Picked moments and their clips are kept.', tone: 'info' }),
    onSettled: update,
  })
  const layout = useMutation({
    mutationFn: (value: ClipLayoutPreference | null) => setRecordingLayout(scanId, value),
    onSuccess: (saved) => {
      cache.setQueryData(scanOptions.queryKey, current => current && { ...current, clip_layout: saved.clip_layout })
      notify({ text: 'Recording layout saved' })
      return cache.invalidateQueries({ queryKey: scanOptions.queryKey })
    },
  })
  const pending = picks.isPending || cancel.isPending || rescan.isPending || layout.isPending
  const results = new Map<number, PickResult>(picks.data?.results.map((item) => [item.candidate_id, item]))
  const source = externalUrl(scan?.url)
  const scanning = scan !== undefined && activeScanStates.has(scan.state)
  const selectable = available.slice(0, maximumPicks)
  const allSelected = selectable.length > 0 && selectable.every((item) => selected.includes(item.id))
  const complete = scan?.scan_end_ms != null && scan.scanned_through_ms >= scan.scan_end_ms
  const ranking = scan !== undefined && isRanking(scan)
  const { options: layoutOptions, layouts } = useLayoutOptions(scan?.clip_layout)
  const recordingLayoutOptions = [{ value: '', label: 'Use workspace default' }, ...layoutOptions]
  const replayThrough = ranking ? scan.chat_replay_through_ms : undefined
  const { state } = useLocation()
  const search = typeof state?.recordingsSearch === 'string' ? state.recordingsSearch : ''

  return (
    <section className="grid gap-5">
      <Link className="text-sm text-muted-foreground hover:text-ink" to={{ pathname: '/recordings', search }}>{search ? '← Back to recordings' : '← All recordings'}</Link>
      {query.isPending && <Loading label="Loading recording…">
        <div className="grid gap-5">
          <div className="grid gap-3"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-4 w-2/5" /></div>
          <Skeleton className="h-14 w-2/3" />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(24rem,2fr)] lg:items-start">
            <div className="grid gap-4"><Skeleton className="aspect-video" /><Skeleton className="h-16" /></div>
            <SkeletonRows count={5} className="panel" />
          </div>
        </div>
      </Loading>}
      <QueryError query={query} what="this recording" />
      {scan && <>
        <header className="grid gap-4">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="grid min-w-0 gap-2">
              <RecordingName scanId={scanId} name={scan.name} title={recordingTitle(scan)} />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <StatusPill text={scanStatusLabel(scan) ?? label(scan.state)} tone={scanning ? 'active' : scan.state === 'ready' ? 'live' : 'wait'} />
                {scan.name && scan.creator && (scan.profile_id
                  ? <Link className="hover:text-ink" to={`/streamers/${encodeURIComponent(scan.profile_id)}`}>{scan.creator}</Link>
                  : <span>{scan.creator}</span>)}
                {source && <a className="hover:text-ink" href={source} target="_blank" rel="noreferrer">Open recording ↗</a>}
                <RecordingStreamer scan={scan} />
              </div>
            </div>
            {scanning && <Button variant="outline" type="button" disabled={pending} onClick={() => cancel.mutate()}
              title={ranking ? 'Stops ranking and keeps the audio-only moments' : undefined}>
              {ranking ? 'Skip ranking' : 'Stop scan'}
            </Button>}
            {!scanning && <div className="flex flex-wrap items-center gap-2">
              <RescanDialog model={scan.model} disabled={pending} pending={rescan.isPending} error={rescan.error}
                onOpen={rescan.reset} onRescan={rescan.mutateAsync} />
              <DeleteButton kind="recording" id={scanId} name={recordingTitle(scan)} menuLabel="More recording actions"
                consequence="Removes this recording, its moments and the clip jobs made only from it. Clips shared with other work stay."
                onDeleted={() => void navigate('/recordings')} />
            </div>}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <dl className="recording-figures" aria-label="Recording figures">
              <div><dt>Moments found</dt><dd>{scan.candidates.length}</dd></div>
              <div><dt>Picked</dt><dd>{picked.length}</dd></div>
              <div className={ready > 0 ? 'lead' : undefined}><dt>Clips ready</dt><dd>{ready}</dd></div>
            </dl>
            <ScanSignals signals={scan.signals} recordingUrl={scan.url} />
          </div>
        </header>

        {ranking && <section className="panel grid gap-2" aria-label="Ranking progress" role="status">
          <span className="text-sm">
            {replayThrough != null
              ? <>Downloading chat replay: through <span className="tabular-nums">{offset(replayThrough)}</span> of <span className="tabular-nums">{offset(scan.scan_end_ms ?? 0)}</span></>
              : 'Audio scanned. Ranking moments with viewer signals.'}
          </span>
          {replayThrough != null && scan.scan_end_ms
            ? <Progress aria-label="Chat replay download" value={Math.min(100, 100 * replayThrough / scan.scan_end_ms)} />
            : null}
          <p className="text-sm text-muted-foreground">{replayThrough != null
            ? 'Moments are re-ranked once it finishes, or after 8 minutes with the chat downloaded so far. The moments below are audio-only until then.'
            : 'Checking for a chat replay. The moments below are audio-only until ranking finishes.'}</p>
        </section>}
        {(!complete || scan.reason || scan.gaps.length > 0) && <section className="panel grid gap-2" aria-label="Scan progress">
          <span className="text-sm">Scanned {offset(scan.scanned_through_ms)}{scan.scan_end_ms !== null && ` of ${offset(scan.scan_end_ms)}`}</span>
          {scan.scan_end_ms !== null && scan.scan_end_ms > 0 && <Progress aria-label="Scan progress" value={Math.min(100, 100 * scan.scanned_through_ms / scan.scan_end_ms)} />}
          {scan.reason && scan.state !== 'ready' && <p className="text-sm text-muted-foreground">{sentence(scan.reason)}</p>}
          {scan.gaps.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {scan.gaps.map((gap) => <li key={`${gap.start_ms}-${gap.end_ms}-${gap.reason}`}>Not scanned {offset(gap.start_ms)} to {offset(gap.end_ms)} · {label(gap.reason)}</li>)}
          </ul>}
        </section>}
        <CommandError error={cancel.error} />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(24rem,2fr)] lg:items-start">
          <div className="contents lg:grid lg:min-w-0 lg:gap-5">
            <div id={playerId} className="order-1 min-w-0 scroll-mt-4">
              <SectionErrorBoundary key={active?.id} what="the moment player"><MomentPlayer recordingUrl={scan.url} moment={active} /></SectionErrorBoundary>
            </div>
            {active && <div className="order-3 min-w-0"><WhyThisMoment scan={scan} moment={active} rank={rank} ranked={rankOrder.length} score={relativeScore(active.score, bestScore)} scanning={scanning} /></div>}
            <div className="order-4 min-w-0">
              {scan.signal_lanes
                ? <SignalLanes scan={scan} lanes={scan.signal_lanes} candidates={scan.candidates} active={active?.id} select={setPlaying} />
                : <MomentTimeline candidates={scan.candidates} end={scan.scan_end_ms ?? scan.scanned_through_ms} active={active?.id} select={setPlaying} />}
            </div>
            <section className="panel order-5 grid gap-4" aria-labelledby="clip-settings">
              <h2 id="clip-settings" className="font-medium">Clip settings</h2>
              <div className="grid gap-2">
                <h3 className="text-sm text-muted-foreground">Layout</h3>
                <Select aria-label="Recording clip layout" className="mt-0 max-w-sm" value={scan.clip_layout ?? ''} options={recordingLayoutOptions}
                  disabled={pending || scan.clip_layout === undefined}
                  onChange={(value) => layout.mutate(value === '' ? null : clipLayoutPreference.parse(value))} />
                <p className="text-sm text-muted-foreground">{scan.clip_layout === undefined ? 'Restart ClipFarm with the updated backend to enable this setting.'
                  : `Applies to upcoming renders for this recording. ${layoutFallbackHint}`}</p>
                <Link className="justify-self-start text-sm font-medium text-ink underline-offset-4 hover:underline" to="/layouts/new">Design a custom layout →</Link>
                {layout.isPending && <p role="status" className="text-xs text-muted-foreground">Saving layout…</p>}
                <CommandError error={layout.error} />
                <ReadNotice query={layouts} what="custom layouts" />
              </div>
              <SectionErrorBoundary what="webcam controls"><WebcamBoxPanel scan={scan} embedded /></SectionErrorBoundary>
            </section>
          </div>

          <section className="panel order-2 grid min-w-0 gap-3 lg:order-none lg:sticky lg:top-4" aria-label="Moments">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Moments <span className="font-normal text-muted-foreground tabular-nums">{scan.candidates.length}</span></h2>
                <p className="text-xs text-muted-foreground">Click to play. Tick the ones you want as clips.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {ranked && <Button variant="outline" type="button" aria-pressed={byTime}
                  onClick={() => { setPlaying(active?.id); setByTime(!byTime) }} title={byTime ? 'Sort by score' : 'Sort by time'}>
                  By time
                </Button>}
                {selectable.length > 1 && <Button variant="outline" type="button" disabled={pending} onClick={() =>
                  select(allSelected ? [] : selectable.map((item) => item.id))}>
                  {allSelected ? 'Clear selection' : 'Select all'}
                </Button>}
                <Button type="button" disabled={pending || selected.length === 0} onClick={() => picks.mutate(selected)}>
                  {picks.isPending ? 'Creating…' : selected.length > 0 ? `Create ${selected.length} clip${selected.length === 1 ? '' : 's'}` : 'Create clips'}
                </Button>
              </div>
            </div>
            <CommandError error={picks.error} />
            {picks.data?.results.some((item) => item.status === 'unknown') &&
              <p role="status" className="text-sm text-muted-foreground">{staleMomentMessage}</p>}
            {scan.candidates.length === 0 && <p className="text-muted-foreground">{scanning ? 'Moments appear here as the scan finds them.' : 'No moments to show.'}</p>}
            {scan.candidates.length > 0 && <ul className="divide-y divide-line overflow-hidden moments-list rounded-lg border border-line bg-panel max-h-[70dvh] overflow-y-auto lg:max-h-[calc(100dvh-12rem)]">
              {moments.map((item) => <MomentRow
                key={item.id} scan={scan} item={item} score={relativeScore(item.score, bestScore)} result={results.get(item.id)} checked={selected.includes(item.id)}
                active={item.id === active?.id} play={() => setPlaying(item.id)}
                disabled={pending || (!selected.includes(item.id) && selected.length >= maximumPicks)}
                toggle={() => select(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])}
              />)}
            </ul>}
          </section>
        </div>
        <SectionErrorBoundary what="clips from this recording"><RecordingClips scanId={scan.id} momentOf={(runId) => {
          const moment = scan.candidates.find((item) => item.run_id === runId)
          return moment && { at: moment.start_ms, label: offset(moment.start_ms), select: () => {
            setPlaying(moment.id)
            document.getElementById(playerId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          } }
        }} /></SectionErrorBoundary>
      </>}
    </section>
  )
}

function MomentRow({ scan, item, score, result, checked, active, disabled, toggle, play }: {
  scan: ScanDetail; item: Candidate; score: number | undefined; result: PickResult | undefined; checked: boolean; active: boolean; disabled: boolean;
  toggle: () => void; play: () => void;
}) {
  const start = offset(item.start_ms)
  const details = useId()
  const evidence = useId()
  const status = production(item)
  const run = item.run_id ?? result?.run_id
  const pickProblem = result && item.state === 'available' ? pickLabels[result.status] : undefined

  return (
    <li className={`moment-row grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 border-l-2 px-3 py-3 text-sm ${active
      ? 'border-l-primary bg-white/[0.06]' : `${signalsAgree(item) ? 'border-l-primary/35' : 'border-l-transparent'} hover:bg-white/[0.03]`}`}>
      <div className="pt-0.5">
        {item.state === 'available'
          ? <Checkbox checked={checked} disabled={disabled} onCheckedChange={toggle} aria-label={`Select moment at ${start}`} />
          : <span className="status-dot mt-1.5" data-tone={status?.tone ?? 'neutral'} aria-hidden="true" />}
      </div>
      <div className="grid gap-0.5">
        <button type="button" className="grid gap-0.5 text-left" aria-pressed={active}
          aria-label={`Play moment at ${start}`} aria-describedby={`${evidence} ${details}`} onClick={play}>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
            <span className="tabular-nums">{start} to {offset(item.end_ms)}</span>
            <span id={evidence} className="empty:hidden"><SignalMeters scan={scan} moment={item} /></span>
          </span>
          <span id={details} className="text-xs text-muted-foreground wrap-anywhere">{momentReason(item)}</span>
        </button>
        {pickProblem && <p className="text-destructive" role="status">{pickProblem}</p>}
        {item.reason && item.state === 'available' && !pickProblem && <p className="text-xs text-muted-foreground">{sentence(item.reason)}</p>}
        {status && <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {status.removed
            ? <span role="status" className="event-chip" data-category="problem"><i aria-hidden="true" />{status.text}</span>
            : <span role="status" className="text-muted-foreground">{status.text}</span>}
          {status.clipReady && run && <Link className="font-medium text-ink underline-offset-4 hover:underline" to={`/clips/${encodeURIComponent(run)}`}>Watch and review →</Link>}
          {!status.clipReady && status.removed !== 'job' && run && <Link className="text-muted-foreground hover:text-ink" to={`/runs/${encodeURIComponent(run)}`}>Details</Link>}
        </div>}
        {status && !status.clipReady && item.run?.editorial && <EditorVerdict verdict={item.run.editorial} compact />}
      </div>
      {score !== undefined && <div className="moment-score" title="Score out of 100, relative to this recording's best moment">
        <span className="moment-score-figure">{score}</span>
        <span className="moment-score-bar" aria-hidden="true"><span style={{ width: `${score}%` }} /></span>
        <span className="sr-only">score out of 100</span>
      </div>}
    </li>
  )
}
