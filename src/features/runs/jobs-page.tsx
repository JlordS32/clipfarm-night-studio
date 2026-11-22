import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { apiErrorMessage } from '../../shared/api'
import { QueryError } from '../../shared/feedback'
import { dateLabel, offset, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { busyStates, changeRun, retryStates, runPages, type Run } from './api'
import { ImportDialog } from './import-dialog'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DeleteButton } from '../storage'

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

function JobRow({ run }: { run: Run }) {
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
  const link = `/runs/${encodeURIComponent(run.id)}`
  return (
    <TableRow>
      <TableCell className="max-w-0 w-full">
        <Link className="block truncate font-medium hover:underline" to={link}>{run.source_metadata.credit?.creator ?? 'Clip job'}</Link>
        {window && <span className="block text-xs text-muted-foreground">{offset(window.start_ms ?? 0)} to {window.end_ms == null ? 'automatic end' : offset(window.end_ms)}</span>}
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
  const query = useInfiniteQuery(runPages)
  const [params, setParams] = useSearchParams()
  const selected = (groups.find(group => group.id === params.get('show')) ?? groups[0])
  const runs = [...new Map(query.data?.pages.flat().map(run => [run.id, run])).values()]
  const counts = Object.fromEntries(groups.map(group => [group.id, runs.filter(run => group.states.includes(run.state)).length]))
  const visible = runs.filter(run => selected.states.includes(run.state))
  return (
    <section className="grid min-w-0 gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium">Clip jobs</h1>
          <p className="mt-1 text-muted-foreground">Every picked moment becomes a job: prepare, edit, render and check. Retry what failed or cancel what is no longer needed.</p>
        </div>
        <ImportDialog />
      </div>
      <Tabs className="min-w-0 overflow-x-auto" value={selected.id} onValueChange={(value) => setParams(value === 'active' ? {} : { show: value }, { replace: true })}>
        <TabsList aria-label="Job status">
          {groups.map(group => <TabsTrigger key={group.id} value={group.id}>{group.label}{query.data && <span className="ml-1.5 text-muted-foreground tabular-nums">{counts[group.id]}</span>}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading clip jobs…</p>}
      <QueryError query={query} what="clip jobs" />
      {query.isSuccess && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">{selected.empty}</p>}
      {visible.length > 0 && <div className="min-w-0 rounded-lg border border-line bg-panel">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Source</TableHead><TableHead>Status</TableHead><TableHead className="hidden sm:table-cell">Created</TableHead><TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>{visible.map(run => <JobRow key={run.id} run={run} />)}</TableBody>
        </Table>
      </div>}
      {query.hasNextPage && <Button variant="outline" className="justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading…' : 'Load older jobs'}
      </Button>}
    </section>
  )
}
