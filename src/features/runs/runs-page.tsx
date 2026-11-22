import { useMutation, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../../shared/api'
import { CommandError, ReadError } from '../../shared/feedback'
import { dateLabel, externalUrl, label, offset, sentence } from '../../shared/presentation'
import { Metric } from '../../shared/telemetry'
import { accountQuery, activityQuery, busyStates, changeRun, resumableStates, resumeAccount, retryStates, runPages, runQuery } from './api'
import { ImportForm } from './import-form'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'

export function RunsPage() {
  const query = useInfiniteQuery(runPages)
  const rows = [...new Map(query.data?.pages.flat().map((run) => [run.id, run])).values()]
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-medium tracking-tight">Processing runs</h1>
        <Button asChild variant="outline"><Link to="/recordings">Find moments</Link></Button>
      </div>
      <AccountPanel />
      <ImportForm />
      <section className="panel">
        <h2 className="font-medium">Recent jobs</h2>
        {query.isPending && <p role="status">Loading jobs…</p>}
        {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
        {query.isSuccess && rows.length === 0 && <p className="mt-2 text-muted-foreground">No processing runs yet.</p>}
        <ul className="mt-2 divide-y divide-line">
          {rows.map((run) => (
            <li key={run.id}>
              <Link className="grid gap-1 py-3 sm:grid-cols-[1fr_auto_auto] sm:gap-5 hover:text-white" to={`/runs/${encodeURIComponent(run.id)}`}>
                <span className="min-w-0 truncate">{run.source_metadata.credit?.creator ?? run.id}</span>
                <span className="text-muted-foreground">{sentence(run.state)}</span>
                <span className="text-sm text-muted-foreground">{dateLabel(run.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {query.hasNextPage && <Button variant="outline" className="mt-3" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>Load older runs</Button>}
        <p className="mt-3 text-xs text-muted-foreground">Runs with the same timestamp may be skipped between pages.</p>
      </section>
      <ActivityPanel />
    </div>
  )
}

export function RunDetailPage() {
  const { runId } = useParams()
  return runId ? <RunDetail key={runId} runId={runId} /> : null
}

function RunDetail({ runId }: { runId: string }) {
  const cache = useQueryClient()
  const notify = useToast()
  const query = useQuery(runQuery(runId))
  const command = useMutation({
    mutationFn: async (action: 'retry' | 'cancel') => {
      const latest = await query.refetch({ throwOnError: true })
      const eligible = action === 'retry' ? retryStates : busyStates
      if (!latest.data || !eligible.has(latest.data.state)) throw new ApiError(409)
      await changeRun(runId, action)
    },
    onSuccess: (_, action) => notify({ text: action === 'retry' ? 'Clip job requeued' : 'Clip job cancelled', tone: 'info' }),
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const run = query.data
  const credit = run?.source_metadata.credit
  const source = externalUrl(credit?.original_url ?? run?.source_metadata.video_link?.url)
  const capture = run?.source_metadata.capture_context
  const window = run?.source_metadata.video_link
  const recording = run?.source_metadata.origin?.scan_id
  return (
    <section className="grid gap-4">
      <Link className="text-sm text-muted-foreground hover:text-ink" to={run?.source_metadata.origin?.scan_id ? `/recordings/${encodeURIComponent(run.source_metadata.origin.scan_id)}` : '/'}>← Back to recording</Link>
      <h1 className="text-3xl font-medium">{credit?.creator ?? 'Processing run'}</h1>
      {query.isPending && <p role="status">Loading run…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {run && <div className="grid gap-5 lg:grid-cols-2 lg:items-start"><div className="panel grid gap-3">
        <p className="wrap-anywhere font-mono text-xs text-muted-foreground">{run.id}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt>Status</dt><dd className="text-muted-foreground">{sentence(run.state)}</dd>
          <dt>Disposition</dt><dd className="">{sentence(run.disposition)}</dd>
          <dt>Created</dt><dd>{dateLabel(run.created_at)}</dd>
          {window && <><dt>Requested range</dt><dd>{offset(window.start_ms ?? 0)} to {window.end_ms == null ? 'automatic end' : offset(window.end_ms)}</dd></>}
          {capture && <><dt>Capture window</dt><dd>{offset(capture.start_ms)} to {offset(capture.end_ms)} (capture-relative)</dd></>}
        </dl>
        <div className="flex flex-wrap gap-2">
          {source && <Button asChild variant="outline"><a href={source} target="_blank" rel="noreferrer">Open source</a></Button>}
          {recording && <Button asChild variant="outline"><Link to={`/recordings/${encodeURIComponent(recording)}`}>Open recording scan</Link></Button>}
          {run.current_revision_id && <Button asChild><Link to={`/clips/${encodeURIComponent(runId)}`}>Open clip</Link></Button>}
          {retryStates.has(run.state) && <Button variant="outline" type="button" disabled={command.isPending || run.invocations.some((invocation) => invocation.state === 'reserved' || invocation.state === 'ambiguous')} onClick={() => command.mutate('retry')}>Retry run</Button>}
          {busyStates.has(run.state) && <Button variant="outline" type="button" disabled={command.isPending} onClick={() => command.mutate('cancel')}>Cancel run</Button>}
        </div>
        <CommandError error={command.error} />
        </div><div className="panel grid gap-3"><h2 className="font-medium">Processing stages</h2>
        {run.jobs.length === 0 && <p className="text-muted-foreground">No stages recorded yet.</p>}
        <ol className="divide-y divide-line">
          {run.jobs.map((job) => <li className="grid grid-cols-[1fr_1fr_auto] gap-2 py-2 text-sm" key={job.id}>
            <span>{sentence(job.stage)}</span><span>{sentence(job.status)}</span><span className="text-muted-foreground">Attempts {job.attempts}</span>
          </li>)}
        </ol>
        {run.invocations.length > 0 && <p className="text-sm text-muted-foreground">Editorial invocations {run.invocations.map((item) => label(item.state)).join(', ')}</p>}
      </div></div>}
    </section>
  )
}

const accountLabels: Record<string, string> = {
  ready: 'Ready',
  waiting_quota: 'Waiting on quota',
  auth_required: 'Sign-in needed',
  blocked: 'Needs attention',
}

export function ActiveRunsOverview() {
  const query = useInfiniteQuery(runPages)
  const recent = [...new Map(query.data?.pages.flat().map((run) => [run.id, run])).values()]
  const running = recent.filter((run) => run.state === 'running').length
  const queued = recent.filter((run) => run.state === 'queued').length
  const value = query.isPending ? 'Checking…' : query.isError ? 'Unavailable' :
    running ? `${running} running` : queued ? `${queued} queued` : query.hasNextPage ? 'None in recent runs' : 'No active runs'
  const detail = query.isError ? undefined : running && queued ? `${queued} queued` : query.hasNextPage && (running || queued) ? 'Recent runs' : undefined
  return <Metric title="Active runs" value={value} detail={detail} tone={query.isSuccess && running ? 'active' : undefined} to="/runs" link="View runs" />
}

export function AccountPanel({ compact = false }: { compact?: boolean }) {
  const cache = useQueryClient()
  const account = useQuery(accountQuery)
  const command = useMutation({
    mutationFn: async () => {
      const latest = await account.refetch({ throwOnError: true })
      if (!latest.data || !resumableStates.has(latest.data.state) || latest.data.active_invocations) throw new ApiError(409)
      await resumeAccount()
    },
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['account'] }),
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const state = account.data?.state
  const status = state ? accountLabels[state] ?? label(state) : 'Unavailable'
  if (compact) return <Metric title="AI Editor"
    value={account.isPending ? 'Checking…' : account.isError ? 'Unavailable' : account.data?.editorial_enabled === false ? 'Off' : status}
    detail={account.isSuccess && account.data.editorial_enabled === false && state !== 'ready' ? status : undefined}
    tone={account.isSuccess && state === 'waiting_quota' && account.data.editorial_enabled ? 'wait' : undefined}
    link="Account & recovery" to="/runs#account-recovery" />

  return (
    <section className="panel" id="account-recovery" aria-label="AI Editor">
      <h2 className="font-medium">AI Editor</h2>
      {account.isPending && <p role="status" className="text-muted-foreground">Loading account…</p>}
      {account.isError && <ReadError error={account.error} retry={() => void account.refetch()} />}
      {account.data && <div className="mt-2 grid gap-2 text-sm">
        <p className="text-ink">{status}</p>
        <p className="text-muted-foreground">{account.data.editorial_enabled ? 'Editing on' : 'Editing off'}</p>
        {account.data.reason && <p className="text-muted-foreground">{sentence(account.data.reason)}</p>}
        {account.data.reset_at && <p>Recorded retry time {dateLabel(account.data.reset_at)}</p>}
        {resumableStates.has(account.data.state) && <>
          <p className="text-muted-foreground">Restore sign-in or quota before resuming eligible runs. Use the backend CLI to reconcile ambiguous invocations.</p>
          <Button variant="outline" className="justify-self-start" type="button" disabled={command.isPending || account.data.active_invocations > 0} onClick={() => command.mutate()}>Resume account</Button>
          <CommandError error={command.error} />
        </>}
      </div>}
    </section>
  )
}

const eventLabels: Record<string, string> = {
  run_created: 'Run queued',
  reviewed: 'Review saved',
  stage_completed: 'Stage finished',
  stage_failed: 'Stage failed',
}

export function ActivityPanel({ compact = false }: { compact?: boolean }) {
  const query = useInfiniteQuery(activityQuery)
  const [params, setParams] = useSearchParams()
  const kind = compact ? '' : params.get('event') ?? ''
  const events = [...new Map(query.data?.pages.flat().map((event) => [event.id, event])).values()]
  const kinds = [...new Set(events.map((event) => event.kind))]
  const matching = events.filter((event) => !kind || event.kind === kind)
  return (
    <section className="panel">
      <h2 className="font-medium">Activity</h2>
      {query.isPending && <p role="status">Loading activity…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {!compact && kinds.length > 0 && <label className="mt-3 block text-sm">Event type<Select value={kind}
        options={[{ value: '', label: 'All events' }, ...kinds.map((value) => ({ value, label: label(value) }))]}
        onChange={(value) => setParams(value ? { event: value } : {})} /></label>}
      <ol className="mt-3 border-l border-line pl-3">
        {(compact ? matching.slice(0, 5) : matching).map((event) => <li className="pb-3 text-sm last:pb-0" key={event.id}>
          {event.run_id ? <Link className="text-ink hover:underline" to={`/runs/${encodeURIComponent(event.run_id)}`}>{eventLabels[event.kind] ?? label(event.kind)}</Link> :
            <span>{eventLabels[event.kind] ?? label(event.kind)}</span>}
          <time dateTime={event.created_at} className="mt-0.5 block text-xs text-muted-foreground">{dateLabel(event.created_at)}</time>
        </li>)}
      </ol>
      {query.isSuccess && !matching?.length && <p className="text-sm text-muted-foreground">No matching events.</p>}
      {!compact && query.hasNextPage && <Button variant="outline" className="mt-3" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>Load older events</Button>}
    </section>
  )
}
