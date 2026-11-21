import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../shared/api'
import { CommandError, ReadError } from '../../shared/feedback'
import { dateLabel, externalUrl, label, offset } from '../../shared/presentation'
import { DrillDown, Metric } from '../../shared/telemetry'
import { changeWatch, liveQuery, watchesQuery, type CaptureSession, type Watch, type WatchScope } from './api'
import { WatchForm } from './watch-form'

const minimumMediaWarningMs = 45_000
const segmentIntervalsBeforeWarning = 3
const msPerSecond = 1_000
const recordingStates = new Set(['recording', 'draining'])
const presentSessionStates = new Set([...recordingStates, 'pending'])
const megabyte = 1_048_576
const newWatch = 'new'

export function CaptureOverview() {
  const query = useQuery(liveQuery)
  const recording = query.data?.sessions.filter((session) => session.state === 'recording').length ?? 0
  const draining = query.data?.sessions.filter((session) => session.state === 'draining').length ?? 0
  const value = query.isPending ? 'Checking…' : query.isError ? 'Unavailable' :
    recording ? 'Recording' : draining ? 'Wrapping up' : 'Idle'
  const detail = query.isSuccess && recording ? `${recording} live session${recording === 1 ? '' : 's'}` : undefined
  return <Metric title="Capture session" value={value} detail={detail} tone={query.isSuccess && recording ? 'live' : undefined} to="/sources#service-health" link="Service health" />
}

function feedStatus(watch: Watch) {
  if (watch.stale) {
    if (!watch.last_success_at) return 'Awaiting first check'
    return watch.observed_state === 'live' ? 'Last seen live · status out of date' : 'Status out of date'
  }
  if (watch.observed_state === 'live') return 'Live'
  if (watch.observed_state === 'offline') return 'Offline'
  return 'Unknown'
}

export function SourceMonitor() {
  const query = useQuery(watchesQuery)
  const watch = query.data?.find((item) => !item.stale && item.observed_state === 'live') ?? query.data?.[0]
  return (
    <section className="panel">
      <div className="flex items-baseline justify-between gap-3"><h2 className="font-semibold">Source monitor</h2><DrillDown to="/sources">Sources</DrillDown></div>
      {query.isPending && <p className="mt-2 text-sm text-muted" role="status">Checking sources…</p>}
      {query.isError && <p className="mt-2 text-sm text-muted">Sources unavailable.</p>}
      {query.isSuccess && !watch && <p className="mt-2 text-sm text-muted">No watched sources.</p>}
      {watch && !query.isError && <>
        <p className="mt-3 text-sm font-medium">{watch.config.creator}</p>
        <dl className="mt-2 space-y-1.5 text-xs">
          <div className="flex justify-between gap-3"><dt className="text-muted">Feed status</dt><dd className="text-right">{feedStatus(watch)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Auto-clipping</dt><dd>{watch.candidate_enabled ? 'On' : 'Off'}</dd></div>
        </dl>
      </>}
    </section>
  )
}

export function SourcesPage() {
  const [editing, setEditing] = useState<Watch | typeof newWatch>()
  const watches = useQuery(watchesQuery)
  const live = useQuery(liveQuery)

  return (
    <section className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Sources</h1>
        <button className="action primary" type="button" onClick={() => setEditing(newWatch)} disabled={!!editing}>Add watch</button>
      </div>
      <div className="panel" id="service-health">
        <h2 className="font-semibold">Service health</h2>
        {live.isPending && <p className="mt-2 text-muted" role="status">Loading live status…</p>}
        {live.isError && <ReadError error={live.error} retry={() => void live.refetch()} />}
        {live.data && <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">Observer</dt><dd>{live.data.observer.active ? 'Lease active' : 'Lease inactive'}</dd><dd className="text-xs text-muted">{dateLabel(live.data.observer.updated_at)}</dd></div>
          <div><dt className="text-muted">Recorder capacity</dt><dd>{live.data.capacity.recorder_slots} slots · {live.data.capacity.node_slots} per node</dd></div>
          <div><dt className="text-muted">Chat signals</dt><dd className="capitalize">{label(live.data.chat_capability)}</dd></div>
        </dl>}
      </div>
      {editing === newWatch && <WatchForm close={() => setEditing(undefined)} />}
      {editing && editing !== newWatch && <WatchForm key={editing.id} watch={editing} close={() => setEditing(undefined)} />}
      {watches.isPending && <p className="text-muted" role="status">Loading watched channels…</p>}
      {watches.isError && <ReadError error={watches.error} retry={() => void watches.refetch()} />}
      {watches.isSuccess && watches.data.length === 0 && <p className="panel text-muted">No channels are being watched. Add a watch to configure a source.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {watches.data?.map((watch) => <WatchCard key={watch.id} watch={watch}
          session={live.data?.sessions.find((session) => session.watch_id === watch.id && presentSessionStates.has(session.state)) ??
            live.data?.sessions.find((session) => session.watch_id === watch.id)}
          segmentSeconds={live.data?.capture_policy.segment_seconds}
          observedAt={live.dataUpdatedAt} edit={() => setEditing(watch)} editing={!!editing} />)}
      </div>
    </section>
  )
}

function WatchCard({ watch, session, observedAt, segmentSeconds, edit, editing }: {
  watch: Watch; session: CaptureSession | undefined; observedAt: number; segmentSeconds: number | undefined; edit: () => void; editing: boolean;
}) {
  const cache = useQueryClient()
  const command = useMutation({
    mutationFn: async ({ scope, enabled }: { scope: WatchScope; enabled: boolean }) => {
      const latest = await cache.fetchQuery({ ...watchesQuery, staleTime: 0 })
      const current = latest.find((item) => item.id === watch.id)
      if (!current) throw new ApiError(404)
      const currentValue = scope === 'capture' ? current.enabled : current.candidate_enabled
      if (currentValue !== enabled) await changeWatch(watch.id, scope, enabled)
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ['sources'] }),
  })
  const source = externalUrl(session?.original_url ?? watch.original_url)
  return (
    <article className="panel grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="font-semibold">{watch.config.creator}</h2><p className="text-sm text-muted">{watch.channel_id} · <span className="capitalize">{watch.provider}</span></p></div>
        <button className="action" type="button" onClick={edit} disabled={editing || command.isPending}>Edit watch</button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted">Feed status</dt><dd>{feedStatus(watch)}</dd>
        <dt className="text-muted">Auto-clipping</dt><dd>{watch.candidate_enabled ? 'On' : 'Off'}</dd>
        <dt className="text-muted">Last provider success</dt><dd>{dateLabel(watch.last_success_at)}</dd>
        <dt className="text-muted">Capture intent</dt><dd className="capitalize">{watch.capture_intent ? 'Requested' : 'Inactive'}{watch.intent_reason && ` · ${label(watch.intent_reason)}`}</dd>
        <dt className="text-muted">Recorder</dt><dd className="capitalize">{session ? label(session.state) : 'No session'}{session?.reason && ` · ${label(session.reason)}`}</dd>
        {session && <CaptureDetails key={session.id} session={session} observedAt={observedAt} segmentSeconds={segmentSeconds ?? 0} />}
      </dl>
      <div className="flex flex-wrap gap-2">
        <button className="action" type="button" disabled={editing || command.isPending} onClick={() => command.mutate({ scope: 'capture', enabled: !watch.enabled })}>{watch.enabled ? 'Pause capture' : 'Resume capture'}</button>
        <button className="action" type="button" disabled={editing || command.isPending} onClick={() => command.mutate({ scope: 'candidates', enabled: !watch.candidate_enabled })}>{watch.candidate_enabled ? 'Pause candidates' : 'Resume candidates'}</button>
        {source && <a className="action" href={source} target="_blank" rel="noreferrer">Open source</a>}
      </div>
      {session?.state === 'draining' && <p className="text-sm text-muted">Capture is draining. The recorder will stop after draining completes.</p>}
      <CommandError error={command.error} />
    </article>
  )
}

function CaptureDetails({ session, observedAt, segmentSeconds }: { session: CaptureSession; observedAt: number; segmentSeconds: number }) {
  const latest = session.capture.segments.latest_ms
  const epoch = session.epoch
  const [lastChange, setLastChange] = useState({ latest, epoch, at: observedAt })
  const stable = lastChange.latest === latest && lastChange.epoch === epoch
  if (!stable) setLastChange({ latest, epoch, at: observedAt })
  const mediaWarningMs = Math.max(minimumMediaWarningMs, segmentSeconds * msPerSecond * segmentIntervalsBeforeWarning)
  const stalled = session.state === 'recording' && stable && observedAt - lastChange.at >= mediaWarningMs
  const detector = session.detector?.epoch === session.epoch ? session.detector : undefined

  return <>
    <dt className="text-muted">Recorder lease</dt><dd>{dateLabel(session.lease_until)}</dd>
    <dt className="text-muted">Captured media</dt><dd>{latest === null ? 'No media received' : `${offset(latest)} (capture-relative) · ${session.capture.segments.count} segments · ${(session.capture.segments.bytes / megabyte).toFixed(1)} MiB`}
      {stalled && <span className="block text-alert">Media has not advanced in this view.</span>}
    </dd>
    <dt className="text-muted">Detector</dt><dd>{detector ? `Processed through ${offset(detector.through_ms)}` : 'No detector progress for this recording epoch'}
      {detector && latest !== null && <span className="block text-muted">Lag {offset(Math.max(0, latest - detector.through_ms))}</span>}
      {detector?.last_issue && <span className="block capitalize text-alert">{label(detector.last_issue)}</span>}
    </dd>
  </>
}
