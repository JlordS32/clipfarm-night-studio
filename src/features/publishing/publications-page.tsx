import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { QueryError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { SkeletonRows } from '../../shared/skeleton'
import { artifactUrl } from '../../shared/artifact-url'
import { allPublicationsQuery, publicationCountsQuery, type PublicationState, type Provider } from './api'
import { isScheduled, providerLabels } from './presentation'
import { PublicationRow } from './publish-panel'
import { Button } from '@/components/ui/button'

type Tab = 'attention' | 'progress' | 'scheduled' | 'published' | 'all'
// Each tab is a set of states; "Needs you" first, since those wait on the owner.
const tabs: { id: Tab; label: string; states?: PublicationState[]; empty: string }[] = [
  { id: 'attention', label: 'Needs you', states: ['failed', 'unconfirmed'], empty: 'Nothing needs you. Failed uploads and ones ClipFarm couldn’t confirm show here.' },
  { id: 'progress', label: 'In progress', states: ['queued', 'uploading', 'processing'], empty: 'Nothing is uploading right now.' },
  { id: 'scheduled', label: 'Scheduled', states: ['queued'], empty: 'No uploads are scheduled.' },
  { id: 'published', label: 'Published', states: ['published'], empty: 'Nothing published yet. Approved clips you publish show here.' },
  { id: 'all', label: 'All', empty: 'No uploads yet. Publish an approved clip from its page or the gallery.' },
]
const platformOptions = [
  { value: '', label: 'Every platform' },
  ...(['youtube', 'tiktok', 'instagram', 'facebook'] as Provider[]).map((value) => ({ value, label: providerLabels[value] })),
]

// Every upload in one place: what is waiting on the owner, what is on its way, what is scheduled and what went out.
export function PublicationsPage() {
  const [params, setParams] = useSearchParams()
  const counts = useQuery(publicationCountsQuery)
  const requested = tabs.find((item) => item.id === params.get('tab'))
  const attention = (counts.data?.failed ?? 0) + (counts.data?.unconfirmed ?? 0)
  const tab = requested ?? (attention > 0 ? tabs[0] : tabs[3])
  const provider = (platformOptions.find((option) => option.value === params.get('platform'))?.value ?? '') as Provider | ''
  const query = useInfiniteQuery(allPublicationsQuery(tab.states, provider || undefined))
  // "Scheduled" is the queued uploads that wait for a chosen time; "In progress" is the rest of the queue.
  const rows = (query.data?.pages.flat() ?? []).filter((item) =>
    tab.id === 'scheduled' ? isScheduled(item) : tab.id === 'progress' ? !isScheduled(item) : true)
  const count = (item: typeof tabs[number]) => item.id === 'attention' ? attention
    : item.id === 'published' ? counts.data?.published
      : item.id === 'all' ? Object.values(counts.data ?? {}).reduce((sum, value) => sum + value, 0) - (counts.data?.cancelled ?? 0)
        : undefined

  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  return <section className="grid gap-4" aria-labelledby="publications-heading">
    <div>
      <h1 id="publications-heading" className="text-3xl">Publishing</h1>
      <p className="mt-1 text-muted-foreground">Every upload to YouTube, TikTok, Instagram and Facebook, and where each one is.</p>
    </div>
    <div className="clips-toolbar">
      <nav className="flex min-w-0 flex-wrap gap-x-4 sm:gap-x-6" aria-label="Upload state">
        {tabs.map((item) => <button key={item.id} type="button" className="clip-filter" aria-pressed={item.id === tab.id}
          onClick={() => update({ tab: item.id })}>
          {item.label}{count(item) !== undefined && <span className="ml-1.5 tabular-nums text-muted-foreground">{count(item)}</span>}
        </button>)}
      </nav>
      <Select compact aria-label="Filter by platform" options={platformOptions} value={provider}
        onChange={(platform) => update({ platform })} />
    </div>
    <QueryError query={query} what="uploads" />
    {query.isPending && <SkeletonRows count={4} className="settings-rows" />}
    {query.isSuccess && rows.length === 0 && !query.hasNextPage && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">{tab.empty}</p>}
    {rows.length > 0 && <ul className="publications-list" aria-label="Uploads">
      {rows.map((publication) => <li key={publication.id} className="publications-item">
        <Link to={`/clips/${encodeURIComponent(publication.run_id)}`} className="publications-poster" tabIndex={-1} aria-hidden="true">
          <video src={`${artifactUrl(publication.artifact_id)}#t=0.5`} preload="metadata" muted playsInline />
        </Link>
        <div className="grid min-w-0 gap-1">
          <Link className="truncate font-medium hover:underline" to={`/clips/${encodeURIComponent(publication.run_id)}`}>
            {publication.clip_title || publication.metadata.title || 'Untitled clip'}
          </Link>
          <ul className="publish-list"><PublicationRow publication={publication} /></ul>
        </div>
      </li>)}
    </ul>}
    {query.hasNextPage && <Button variant="outline" size="sm" className="justify-self-start" type="button"
      disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
      {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}</Button>}
  </section>
}
