import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../shared/api'
import { CommandError, ReadError } from '../../shared/feedback'
import { dateLabel, externalUrl, label, sentence } from '../../shared/presentation'
import { runQuery } from '../runs'
import { artifactUrl, clipCompleteState, clipQuery, reviewClip, type ClipDetail, type ReviewAction } from './api'
import { revisionNumber } from './presentation'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

const reviewLabels: Record<ReviewAction, string> = {
  approve: 'Approve',
  reject: 'Reject',
  changes_requested: 'Request changes',
}
const conflicts = 409

export function ClipPlayback() {
  const { runId } = useParams()
  if (!runId) return <p role="alert">Choose a clip from the library.</p>
  return <ClipPage key={runId} runId={runId} />
}

function ClipPage({ runId }: { runId: string }) {
  const query = useQuery(clipQuery(runId))
  const recording = useQuery(runQuery(runId)).data?.source_metadata.origin?.scan_id
  return (
    <section aria-labelledby="clip-heading">
      {recording
        ? <Link className="text-sm text-muted-foreground hover:text-ink" to={`/recordings/${encodeURIComponent(recording)}`}>← Back to recording</Link>
        : <Link className="text-sm text-muted-foreground hover:text-ink" to="/clips">← All clips</Link>}
      <h1 id="clip-heading" className="my-4 text-3xl font-medium tracking-tight">Clip review</h1>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading revision…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <ClipInspector clip={query.data} runId={runId} refresh={async () => (await query.refetch({ throwOnError: true })).data} />}
    </section>
  )
}

const reviewToasts: Record<ReviewAction, string> = {
  approve: 'Clip approved', reject: 'Clip rejected', changes_requested: 'Changes requested',
}

function ClipInspector({ clip, runId, refresh }: { clip: ClipDetail; runId: string; refresh: () => Promise<ClipDetail | undefined> }) {
  const [opened, setOpened] = useState(clip.current_revision_id)
  const [loadedRevision, setLoadedRevision] = useState<number>()
  const [unconfirmed, setUnconfirmed] = useState(false)
  const cache = useQueryClient()
  const run = useQuery(runQuery(runId))
  const notify = useToast()
  const decision = useMutation({
    mutationFn: async (action: ReviewAction) => {
      const latest = await refresh()
      if (!latest || latest.current_revision_id !== opened || latest.state !== clipCompleteState) throw new ApiError(conflicts)
      await reviewClip(runId, opened, action)
    },
    onSuccess: (_, action) => notify({ text: reviewToasts[action] }),
    onError: (error) => {
      if (!(error instanceof ApiError) || error.status >= 500) setUnconfirmed(true)
    },
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['clips'] }),
        cache.invalidateQueries({ queryKey: ['runs'] }),
        cache.invalidateQueries({ queryKey: ['activity'] }),
      ])
    },
  })
  const revision = clip.revisions.find((item) => item.id === opened)
  const current = clip.current_revision_id === opened
  const credit = run.data?.source_metadata.credit
  const source = externalUrl(credit?.original_url ?? run.data?.source_metadata.video_link?.url)
  const lastReview = clip.reviews.findLast((review) => review.revision_id === opened)

  return (
    <div className="grid items-start gap-6 border-t border-line pt-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {revision ? <ClipVideo key={revision.id} id={revision.artifact_id} onReady={(ready) => setLoadedRevision(ready ? opened : undefined)} /> :
        <p className="p-5 text-muted-foreground">This revision has no playable render.</p>}
      <div className="grid gap-4 p-5 sm:p-6">
        <div>
          <h2 className="text-xl font-medium">{revision?.decision?.title || 'Rendered clip'}</h2>
          {credit?.creator && <p className="mt-1 text-sm text-muted-foreground">{credit.creator}</p>}
          {source && <a className="mt-1 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-ink hover:underline" href={source} target="_blank" rel="noreferrer">Open original source ↗</a>}
        </div>
        <label className="text-sm">Opened revision<Select value={String(opened)} disabled={decision.isPending}
          options={clip.revisions.map((item) => ({
            value: String(item.id),
            label: `Revision ${revisionNumber(item.revision)}${item.id === clip.current_revision_id ? ' (current)' : ''}`,
          }))}
          onChange={(value) => {
            setLoadedRevision(undefined)
            setOpened(Number(value))
            decision.reset()
          }} /></label>
        {!current && <div className="rounded-md border border-line-hover p-3 text-sm" role="status">
          <p>The opened revision is older than the current render.</p>
          <button type="button" className="mt-2 font-medium text-ink" onClick={() => {
            setLoadedRevision(undefined)
            setOpened(clip.current_revision_id)
            decision.reset()
          }}>Open current revision</button>
        </div>}
        {revision?.decision && <div><h3 className="font-medium">Editorial decision</h3><p className="text-sm text-muted-foreground">{sentence(revision.decision.disposition)}{revision.decision.layout && ` · ${label(revision.decision.layout)}`}</p><p className="text-sm text-muted-foreground">{revision.decision.reason}</p></div>}
        {revision?.assessment && <div><h3 className="font-medium">Assessment</h3><p className="text-sm text-muted-foreground">{sentence(revision.assessment.outcome)}</p><p className="text-sm text-muted-foreground">{revision.assessment.reason}</p></div>}
        {revision?.technical && <Collapsible><CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-sm text-ink">Technical checks<ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" /></CollapsibleTrigger><CollapsibleContent><pre className="mt-2 whitespace-pre-wrap wrap-anywhere text-xs text-muted-foreground">{JSON.stringify(revision.technical, null, 2)}</pre></CollapsibleContent></Collapsible>}
        {clip.state !== clipCompleteState && <p className="text-sm text-muted-foreground">Review opens after the run completes assessment.</p>}
        <div className="flex flex-wrap gap-2" aria-label="Owner decision">
          {(Object.keys(reviewLabels) as ReviewAction[]).map((action) => <Button
            variant={action === 'approve' ? 'default' : 'outline'} type="button" key={action}
            disabled={!current || clip.state !== clipCompleteState || loadedRevision !== opened || decision.isPending || unconfirmed || lastReview?.action === action}
            onClick={() => decision.mutate(action)}
          >{reviewLabels[action]}</Button>)}
        </div>
        {decision.error instanceof ApiError && decision.error.status === conflicts
          ? <p role="alert" className="text-destructive">The backend rejected the decision. Check the current revision and run state before reviewing again.</p>
          : <CommandError error={decision.error} />}
        {unconfirmed && <Button variant="outline" type="button" className="justify-self-start" onClick={() => {
          void refresh().then(() => { setUnconfirmed(false); decision.reset() }, () => undefined)
        }}>Refresh history before trying again</Button>}
        <div><h3 className="font-medium">Review history</h3>
          <ol className="mt-2 divide-y divide-line">
            {clip.reviews.toReversed().map((entry) => {
              const reviewedRevision = clip.revisions.find((item) => item.id === entry.revision_id)
              return <li className="py-2 text-sm" key={entry.id}>
                {reviewLabels[entry.action as ReviewAction] ?? entry.action} · {reviewedRevision ? `Revision ${revisionNumber(reviewedRevision.revision)}` : `Revision ID ${entry.revision_id}`}
                <span className="block text-xs text-muted-foreground">{dateLabel(entry.created_at)}</span>
              </li>
            })}
          </ol>
          {clip.reviews.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No owner decisions yet.</p>}
        </div>
      </div>
    </div>
  )
}

function ClipVideo({ id, onReady }: { id: string; onReady: (ready: boolean) => void }) {
  const [format, setFormat] = useState<'video' | 'image' | 'unavailable'>('video')
  const [attempt, setAttempt] = useState(0)
  return (
    <figure className="grid min-h-64 place-content-center rounded-lg border border-line bg-panel p-4">
      {format === 'video' && <video key={attempt} className="max-h-[65dvh] max-w-full" aria-label="Opened clip render" src={artifactUrl(id)} controls playsInline preload="metadata"
        onLoadedMetadata={() => onReady(true)} onError={() => { setFormat('image'); onReady(false) }} />}
      {format === 'image' && <img className="max-h-[65dvh] max-w-full object-contain" src={artifactUrl(id)} alt="Opened still frame"
        onError={() => setFormat('unavailable')} />}
      {format === 'unavailable' && <figcaption className="mt-3 text-center text-sm" role="alert">
        <p>The render could not be played. It may no longer be in storage.</p>
        <button className="mt-2 font-medium text-ink" type="button" onClick={() => {
          setFormat('video')
          setAttempt((value) => value + 1)
        }}>Retry playback</button>
      </figcaption>}
    </figure>
  )
}
