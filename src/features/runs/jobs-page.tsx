import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Skeleton } from '../../shared/skeleton'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { apiErrorMessage } from '../../shared/api'
import { QueryError, ReadNotice } from '../../shared/feedback'
import { dateLabel, offset } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { busyStates, changeRun, jobCountsQuery, loadedRuns, retryStates, runListQuery, type Run } from './api'
import { isPassed, jobGroup, jobGroups, jobOutcome } from './job-outcome'
import { ProfileFilter, useProfileFilter } from '../streamers'
import { ImportDialog } from './import-dialog'
import { jobRecording, useJobRecordings } from './job-recordings'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DeleteButton } from '../storage'
import { strengthLabel, type JobRecording } from '../recordings'

// Deletion needs finished work; active jobs are cancelled first.
const terminalStates = new Set(['succeeded', 'cancelled', 'failed', 'expired'])

function JobRow({ run, scan }: { run: Run; scan?: JobRecording }) {
  const cache = useQueryClient()
  const notify = useToast()
  const command = useMutation({
    mutationFn: (action: 'retry' | 'cancel') => changeRun(run.id, action),
    onSuccess: (_, action) => notify({ text: action === 'retry' ? 'Clip job requeued' : 'Clip job cancelled', tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error, action) => notify({ text: `Could not ${action} the clip job: ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const window = run.source_metadata.video_link
  const recording = jobRecording(run, scan)
  const link = `/runs/${encodeURIComponent(run.id)}`
  const outcome = jobOutcome(run)
  return (
    <TableRow>
      <TableCell className="max-w-0 w-full px-3 py-3">
        <Link className="block truncate font-medium hover:underline" to={link} title={recording.title}>{recording.title}</Link>
        {isPassed(run) && run.editorial?.reason && <p className="mt-1 truncate text-xs text-muted-foreground"
          title={run.editorial.reason}>{run.editorial.reason}</p>}
        {(window || recording.strength !== undefined) && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {window && <span className="tabular-nums">{offset(window.start_ms ?? 0)} to {window.end_ms == null ? 'automatic end' : offset(window.end_ms)}</span>}
          {recording.strength !== undefined && <span className="tabular-nums" title="Peak audio rise above the recording's rolling baseline">
            {strengthLabel(recording.strength)} audio rise
          </span>}
        </div>}
        {(recording.scanId || recording.source) && <div className="flex flex-wrap gap-x-3 text-xs">
          {recording.scanId && <Link className="py-1 text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
            to={`/recordings/${encodeURIComponent(recording.scanId)}`}>Recording</Link>}
          {recording.source && <a className="inline-flex items-center gap-1 py-1 text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
            href={recording.source} target="_blank" rel="noreferrer">Open source <ArrowUpRight className="size-3" aria-hidden="true" /></a>}
        </div>}
      </TableCell>
      <TableCell className="sm:whitespace-nowrap">
        <span className={`inline-flex items-center gap-2 ${isPassed(run) ? 'text-status-wait' : ''}`}>
          <i className="status-dot" data-tone={outcome.tone} aria-hidden="true" />{outcome.label}
        </span>
      </TableCell>
      <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{dateLabel(run.created_at)}</TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <span className="inline-flex gap-2">
          {retryStates.has(run.state) && <Button size="sm" variant="outline" type="button" disabled={command.isPending} onClick={() => command.mutate('retry')}>Retry</Button>}
          {busyStates.has(run.state) && <Button size="sm" variant="outline" type="button" disabled={command.isPending} onClick={() => command.mutate('cancel')}>Cancel</Button>}
          {run.current_revision_id && <Button size="sm" variant="outline" asChild><Link to={`/clips/${encodeURIComponent(run.id)}`}>Clip</Link></Button>}
          {terminalStates.has(run.state) && <DeleteButton kind="job" id={run.id} size="sm" name={run.source_metadata.credit?.creator ? `the ${run.source_metadata.credit.creator} clip job` : 'this clip job'}
            consequence="Removes this clip job and releases its rendered files. Files shared with other work stay." />}
        </span>
      </TableCell>
    </TableRow>
  )
}

export function JobsPage() {
  const profileId = useProfileFilter()
  const [params, setParams] = useSearchParams()
  const selected = jobGroups.find(group => group.id === params.get('show')) ?? jobGroups[0]
  const query = useInfiniteQuery(runListQuery(profileId, selected.id))
  const counts = useQuery(jobCountsQuery(profileId))
  const runs = loadedRuns(query.data?.pages)
  const visible = runs.filter(run => jobGroup(run) === selected.id)
  const { recordings, failedRecording } = useJobRecordings(visible)
  return (
    <section className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium">Clip jobs</h1>
          <p className="mt-1 text-muted-foreground">Every picked moment becomes a job: prepare, edit, render and check. Retry what failed or cancel what is no longer needed.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProfileFilter />
          <ImportDialog />
        </div>
      </div>
      <Tabs className="min-w-0 max-sm:overflow-x-auto max-sm:py-1" value={selected.id} onValueChange={(value) => {
        const next = new URLSearchParams(params)
        if (value === 'active') next.delete('show')
        else next.set('show', value)
        setParams(next, { replace: true })
      }}>
        <TabsList aria-label="Job status">
          {jobGroups.map(group => <TabsTrigger key={group.id} value={group.id}>{group.label}{counts.data &&
            <span className="ml-1.5 text-muted-foreground tabular-nums">{counts.data[group.id] ?? 0}</span>}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {(query.isPending || query.isFetchingNextPage) && <p role="status" className="sr-only">Loading clip jobs…</p>}
      <QueryError query={query} what="clip jobs" />
      <ReadNotice query={counts} what="job counts" />
      {failedRecording && <ReadNotice query={failedRecording} what="some recording details" />}
      {query.isSuccess && !query.isFetchingNextPage && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">{selected.empty}</p>}
      {(visible.length > 0 || query.isPending || query.isFetchingNextPage) && <div className="min-w-0 rounded-lg border border-line bg-panel" aria-busy={query.isPending || query.isFetchingNextPage}>
        <Table>
          <TableHeader><TableRow>
            <TableHead className="px-3">Source</TableHead><TableHead>Outcome</TableHead><TableHead className="hidden sm:table-cell">Created</TableHead><TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>{visible.map(run => {
            const scanId = run.source_metadata.origin?.scan_id
            return <JobRow key={run.id} run={run} scan={scanId ? recordings.get(scanId) : undefined} />
          })}
            {(query.isPending || query.isFetchingNextPage) && Array.from({ length: query.isPending ? 5 : 2 }, (_, index) =>
              <TableRow key={index} aria-hidden="true">
                <TableCell className="px-3"><Skeleton className="my-2 h-4 w-3/4" /></TableCell>
                <TableCell><Skeleton className="h-3 w-14" /></TableCell>
                <TableCell className="hidden sm:table-cell"><Skeleton className="h-3 w-20" /></TableCell>
                <TableCell><Skeleton className="ml-auto h-7 w-12" /></TableCell>
              </TableRow>)}
          </TableBody>
        </Table>
      </div>}
      {query.hasNextPage && <Button variant="outline" className="justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading…' : 'Load older jobs'}
      </Button>}
    </section>
  )
}
