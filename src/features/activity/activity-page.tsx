import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ChevronDown } from 'lucide-react'
import { QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { clipLink, clipPages, clipTitle } from '../clips'
import { recordingTitle, scanPages } from '../recordings'
import { runPages } from '../runs'
import { activityPages, type ActivityEvent } from './api'
import { categories, categoryChip, categoryOf, type Category } from './categories'
import { describe, routineKinds } from './describe'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Owner = { title: string; to?: string }
type ClipGroup = Owner & { runId: string; events: ActivityEvent[] }
type Group = Owner & { key: string; kind: 'Recording' | 'Clip job' | 'Workspace'; latest: ActivityEvent; events: ActivityEvent[]; clips: ClipGroup[] }

const openGroups = 6

function EventChip({ category }: { category: Category }) {
  return <span className="event-chip" data-category={category}><i aria-hidden="true" />{categoryChip(category)}</span>
}

function EventRow({ event }: { event: ActivityEvent }) {
  const entry = describe(event)
  return (
    <li className="grid grid-cols-[9.5rem_minmax(0,1fr)_auto] items-baseline gap-3 py-2 text-sm max-sm:grid-cols-[minmax(0,1fr)_auto]">
      <span className="max-sm:hidden"><EventChip category={categoryOf(event)} /></span>
      {entry.to ? <Link className="truncate text-ink hover:underline" to={entry.to}>{entry.text}</Link> : <span className="truncate">{entry.text}</span>}
      <time dateTime={event.created_at} className="text-xs whitespace-nowrap text-muted-foreground">{dateLabel(event.created_at)}</time>
    </li>
  )
}

// Places every event under the recording it came from, nesting clip jobs inside their recording; standalone
// clip jobs and workspace events (settings, account) get their own groups. Names come from loaded pages.
function groupEvents(events: ActivityEvent[], lookups: {
  runScan: Map<string, string>; runTitle: Map<string, Owner>; scanTitle: Map<string, string>
}): Group[] {
  const groups = new Map<string, Group>()
  const groupFor = (key: string, make: () => Omit<Group, 'key' | 'events' | 'clips' | 'latest'>, event: ActivityEvent) => {
    let group = groups.get(key)
    if (!group) {
      group = { key, ...make(), latest: event, events: [], clips: [] }
      groups.set(key, group)
    }
    return group
  }
  for (const event of events) {
    const runId = event.run_id ?? undefined
    const scanId = (typeof event.data.scan_id === 'string' ? event.data.scan_id : undefined) ?? (runId ? lookups.runScan.get(runId) : undefined)
    const run: Owner = runId ? lookups.runTitle.get(runId) ?? { title: `Clip job ${runId.slice(0, 8)}`, to: `/runs/${encodeURIComponent(runId)}` } : { title: '' }
    if (scanId) {
      const name = lookups.scanTitle.get(scanId) ?? (typeof event.data.name === 'string' && event.data.name ? event.data.name : 'Recording')
      const group = groupFor(`scan:${scanId}`, () => ({ kind: 'Recording', title: name, to: `/recordings/${encodeURIComponent(scanId)}` }), event)
      if (!runId) group.events.push(event)
      else {
        let clip = group.clips.find(item => item.runId === runId)
        if (!clip) {
          clip = { ...run, runId, events: [] }
          group.clips.push(clip)
        }
        clip.events.push(event)
      }
    } else if (runId) {
      groupFor(`run:${runId}`, () => ({ kind: 'Clip job', ...run }), event).events.push(event)
    } else {
      groupFor('workspace', () => ({ kind: 'Workspace', title: 'Settings & account', to: '/settings' }), event).events.push(event)
    }
  }
  return [...groups.values()]
}

function GroupCard({ group, defaultOpen }: { group: Group; defaultOpen: boolean }) {
  const count = group.events.length + group.clips.reduce((sum, clip) => sum + clip.events.length, 0)
  return (
    <Collapsible defaultOpen={defaultOpen} className="rounded-lg border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="text-xs text-muted-foreground">{group.kind}</span>
          {group.to ? <Link className="truncate font-medium hover:underline" to={group.to}>{group.title}</Link> : <span className="truncate font-medium">{group.title}</span>}
        </div>
        <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-ink">
          {count} event{count === 1 ? '' : 's'} · {dateLabel(group.latest.created_at)}
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="border-t border-line px-5 pb-3">
        {group.events.length > 0 && <ol className="divide-y divide-line">{group.events.map(event => <EventRow key={event.id} event={event} />)}</ol>}
        {group.clips.map(clip => <div key={clip.runId} className="mt-3 border-l-2 border-line pl-4">
          <p className="pt-2 text-xs text-muted-foreground">Clip · {clip.to ? <Link className="text-ink hover:underline" to={clip.to}>{clip.title}</Link> : clip.title}</p>
          <ol className="divide-y divide-line">{clip.events.map(event => <EventRow key={event.id} event={event} />)}</ol>
        </div>)}
      </CollapsibleContent>
    </Collapsible>
  )
}

export function ActivityPage() {
  const query = useInfiniteQuery(activityPages)
  const runs = useInfiniteQuery(runPages)
  const clips = useInfiniteQuery(clipPages)
  const scans = useInfiniteQuery(scanPages)
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'timeline' ? 'timeline' : 'grouped'
  const routine = params.get('routine') === '1'
  const only = new Set((params.get('only') ?? '').split(',').filter(Boolean) as Category[])

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  function toggle(category: Category) {
    const next = new Set(only)
    if (next.has(category)) next.delete(category)
    else next.add(category)
    update('only', [...next].join(','))
  }

  const events = [...new Map(query.data?.pages.flat().map(event => [event.id, event])).values()]
    .filter(event => routine || !routineKinds.has(event.kind))
  const counts = Object.fromEntries(categories.map(item => [item.id, events.filter(event => categoryOf(event) === item.id).length]))
  const visible = events.filter(event => only.size === 0 || only.has(categoryOf(event)))

  const runScan = new Map<string, string>()
  const runTitle = new Map<string, Owner>()
  for (const run of runs.data?.pages.flat() ?? []) {
    if (run.source_metadata.origin?.scan_id) runScan.set(run.id, run.source_metadata.origin.scan_id)
    runTitle.set(run.id, { title: run.source_metadata.credit?.creator ? `${run.source_metadata.credit.creator} clip job` : `Clip job ${run.id.slice(0, 8)}`, to: `/runs/${encodeURIComponent(run.id)}` })
  }
  for (const clip of clips.data?.pages.flat() ?? []) runTitle.set(clip.run_id, { title: clipTitle(clip), to: clipLink(clip) })
  const scanTitle = new Map((scans.data?.pages.flat() ?? []).map(scan => [scan.id, recordingTitle(scan)]))
  const groups = groupEvents(visible, { runScan, runTitle, scanTitle })

  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-medium">Activity</h1>
        <p className="mt-1 text-muted-foreground">What the backend recorded, grouped by the recording and clip it belongs to, newest first.</p>
      </div>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Tabs value={view} onValueChange={(value) => update('view', value === 'timeline' ? 'timeline' : '')}>
            <TabsList aria-label="Activity view">
              <TabsTrigger value="grouped">By recording</TabsTrigger>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
            </TabsList>
          </Tabs>
          <label className="flex items-center gap-3 text-sm text-muted-foreground">
            <Switch checked={routine} onCheckedChange={(checked) => update('routine', checked ? '1' : '')} />
            Show routine events
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by event type">
          {categories.map(item => (
            <button key={item.id} type="button" className="event-filter" data-category={item.id} aria-pressed={only.has(item.id)} onClick={() => toggle(item.id)}>
              <i aria-hidden="true" />{item.label}<span className="tabular-nums text-muted-foreground">{counts[item.id]}</span>
            </button>
          ))}
          {only.size > 0 && <Button size="sm" variant="ghost" type="button" onClick={() => update('only', '')}>Show all</Button>}
        </div>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading activity…</p>}
      <QueryError query={query} what="the activity history" />
      {query.isSuccess && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">No matching events in the loaded history.</p>}
      {view === 'grouped' && groups.length > 0 && <div className="grid gap-3" aria-label="Activity by recording">
        {groups.map((group, index) => <GroupCard key={group.key} group={group} defaultOpen={index < openGroups} />)}
      </div>}
      {view === 'timeline' && visible.length > 0 && <ol className="divide-y divide-line rounded-lg border border-line bg-panel px-5 py-1" aria-label="Activity history">
        {visible.map(event => <EventRow key={event.id} event={event} />)}
      </ol>}
      {query.hasNextPage && <Button variant="outline" className="justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading…' : 'Load older events'}
      </Button>}
    </section>
  )
}
