import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../shared/api'
import { CommandError, QueryError } from '../../shared/feedback'
import { artifactUrl } from '../../shared/artifact-url'
import { dateLabel, externalUrl, label, offset, sentence } from '../../shared/presentation'
import { busyStates, changeRun, retryStates, runQuery } from './api'
import { isPassed, jobOutcome } from './job-outcome'
import { PassActions } from './pass-actions'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { EditorVerdict } from '../../shared/editor-verdict'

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
  const passed = run && isPassed(run)
  const moment = run?.passed_moment
  const outcome = run && jobOutcome(run)
  return (
    <section className="grid gap-4">
      <Link className="text-sm text-muted-foreground hover:text-ink" to={passed ? '/jobs?show=passed' : recording ? `/recordings/${encodeURIComponent(recording)}` : '/jobs'}>
        {passed ? '← Passed jobs' : recording ? '← Back to recording' : '← All clip jobs'}
      </Link>
      <h1 className="text-3xl font-medium">{credit?.creator ?? 'Clip job'}</h1>
      {query.isPending && <Loading label="Loading clip job…"><SkeletonRows count={4} className="rounded-lg border border-line bg-panel" /></Loading>}
      <QueryError query={query} what="this clip job" />
      {passed && <section className="panel grid gap-3" aria-labelledby="recorded-moment-heading">
        <h2 id="recorded-moment-heading" className="font-medium">Recorded moment</h2>
        {moment?.source_artifact_id
          ? <video className="aspect-video max-h-[60vh] w-full rounded-md bg-ground" controls playsInline preload="metadata"
            aria-labelledby="recorded-moment-heading" src={artifactUrl(moment.source_artifact_id)} />
          : <p className="text-sm text-muted-foreground">The recorded video is unavailable.</p>}
        {run.editorial && <EditorVerdict verdict={run.editorial} />}
        {moment?.pass_job_id && <PassActions key={moment.pass_job_id} runId={runId} passJobId={moment.pass_job_id} />}
      </section>}
      {run && <div className="grid gap-5 lg:grid-cols-2 lg:items-start"><div className="panel grid gap-3">
        <p className="wrap-anywhere font-mono text-xs text-muted-foreground">{run.id}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt>Outcome</dt><dd className={passed ? 'text-status-wait' : 'text-muted-foreground'}>{outcome?.label}</dd>
          <dt>Created</dt><dd>{dateLabel(run.created_at)}</dd>
          {window && <><dt>Requested range</dt><dd>{offset(window.start_ms ?? 0)} to {window.end_ms == null ? 'automatic end' : offset(window.end_ms)}</dd></>}
          {capture && <><dt>Capture window</dt><dd>{offset(capture.start_ms)} to {offset(capture.end_ms)} (capture-relative)</dd></>}
        </dl>
        <div className="flex flex-wrap gap-2">
          {source && <Button asChild variant="outline"><a href={source} target="_blank" rel="noreferrer">Open source</a></Button>}
          {recording && <Button asChild variant="outline"><Link to={`/recordings/${encodeURIComponent(recording)}`}>Open recording scan</Link></Button>}
          {run.current_revision_id && <Button asChild><Link to={`/clips/${encodeURIComponent(runId)}`}>Open clip</Link></Button>}
          {retryStates.has(run.state) && <Button variant="outline" type="button" disabled={command.isPending || run.invocations.some((invocation) => invocation.state === 'reserved' || invocation.state === 'ambiguous')} onClick={() => command.mutate('retry')}>Retry job</Button>}
          {busyStates.has(run.state) && <Button variant="outline" type="button" disabled={command.isPending} onClick={() => command.mutate('cancel')}>Cancel job</Button>}
        </div>
        <CommandError error={command.error} />
        {run.pass_recovery?.action === 'make_clip' && run.current_revision_id &&
          <p className="text-sm text-status-wait">Made over the editor’s pass</p>}
        {run.editorial && !passed && <div className="border-t border-line pt-3"><EditorVerdict verdict={run.editorial} /></div>}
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
