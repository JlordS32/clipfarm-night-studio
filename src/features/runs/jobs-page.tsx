import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Skeleton } from '../../shared/skeleton'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { apiErrorMessage } from '../../shared/api'
import { QueryError, ReadNotice } from '../../shared/feedback'
import { dateLabel, offset, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { busyStates, changeRun, loadedRuns, retryStates, runListQuery, type Run } from './api'
import { ProfileFilter, useProfileFilter } from '../streamers'
import { ImportDialog } from './import-dialog'
import { jobRecording, useJobRecordings } from './job-recordings'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DeleteButton } from '../storage'
import { strengthLabel, type JobRecording } from '../recordings'

type JobGroup = 'active' | 'waiting' | 'failed' | 'done'
const groups: { id: JobGroup; label: string; states: string[]; tone: string; empty: string }[] = [
  { id: 'active', label: 'Running', states: ['queued', 'running'], tone: 'active', empty: 'Nothing is queued or running.' },
  { id: 'waiting', label: 'Waiting', states: ['waiting_quota', 'auth_required', 'blocked'], tone: 'wait', empty: 'No clip jobs are waiting on the model account.' },
  { id: 'failed', label: 'Failed', states: ['failed', 'expired'], tone: 'alert', empty: 'No failed clip jobs.' },
  { id: 'done', label: 'Done', states: ['succeeded', 'cancelled'], tone: 'live', empty: 'No finished clip jobs yet.' },
]
// Deletion needs finished work; active jobs are cancelled first.
const terminalStates = new Set(['succeeded', 'cancelled', 'failed', 'expired'])
const groupOf = (state: string) => groups.find(group => group.states.includes(state))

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
  return (
    <TableRow>
      <TableCell className="max-w-0 w-full px-3 py-3">
        <Link className="block truncate font-medium hover:underline" to={link} title={recording.title}>{recording.title}</Link>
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
      <TableCell className="whitespace-nowrap">
        <span className="inline-flex items-center gap-2"><i className="status-dot" data-tone={groupOf(run.state)?.tone} aria-hidden="true" />{sentence(run.state)}</span>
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
  const query = useInfiniteQuery(runListQuery(profileId))
  const [params, setParams] = useSearchParams()
  const selected = (groups.find(group => group.id === params.get('show')) ?? groups[0])
  const runs = loadedRuns(query.data?.pages)
  const counts = Object.fromEntries(groups.map(group => [group.id, runs.filter(run => group.states.includes(run.state)).length]))
  const visible = runs.filter(run => selected.states.includes(run.state))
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
          {groups.map(group => <TabsTrigger key={group.id} value={group.id}>{group.label}{query.data && <span className="ml-1.5 text-muted-foreground tabular-nums">{counts[group.id]}</span>}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {(query.isPending || query.isFetchingNextPage) && <p role="status" className="sr-only">Loading clip jobs…</p>}
      <QueryError query={query} what="clip jobs" />
      {failedRecording && <ReadNotice query={failedRecording} what="some recording details" />}
      {query.isSuccess && !query.isFetchingNextPage && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">{selected.empty}</p>}
      {(visible.length > 0 || query.isPending || query.isFetchingNextPage) && <div className="min-w-0 rounded-lg border border-line bg-panel" aria-busy={query.isPending || query.isFetchingNextPage}>
        <Table>
          <TableHeader><TableRow>
            <TableHead className="px-3">Source</TableHead><TableHead>Status</TableHead><TableHead className="hidden sm:table-cell">Created</TableHead><TableHead className="text-right">Actions</TableHead>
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
