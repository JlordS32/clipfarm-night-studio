import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { ChevronDown, Download } from 'lucide-react'
import { ApiError } from '../../shared/api'
import { CommandError, FieldError, QueryError } from '../../shared/feedback'
import { dateLabel, externalUrl, label, sentence } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { isTyping } from '../../shared/keyboard'
import { VideoPlayer } from '../../shared/media-player'
import { useToast } from '../../shared/use-toast'
import { runQuery } from '../runs'
import { DeleteButton } from '../storage'
import { artifactUrl, clipCompleteState, clipEditsQuery, clipQuery, isPendingEdit, reviewClip, type ClipDetail, type EditRequest, type ReviewAction } from './api'
import { EditDialog } from './edit-dialog'
import { revisionNumber } from './presentation'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

type Revision = ClipDetail['revisions'][number]

const reviewLabels: Record<ReviewAction, string> = {
  approve: 'Approve',
  reject: 'Reject',
  changes_requested: 'Request changes',
}
const reviewToasts: Record<ReviewAction, string> = {
  approve: 'Clip approved', reject: 'Clip rejected', changes_requested: 'Changes requested',
}
// One-key review decisions, offered where the owner works through a queue.
const reviewKeys: Record<string, ReviewAction> = { a: 'approve', r: 'reject', c: 'changes_requested' }
const shortcutFor = Object.fromEntries(Object.entries(reviewKeys).map(([key, action]) => [action, key.toUpperCase()]))
const conflicts = 409


export function ClipPlayback() {
  const { runId } = useParams()
  if (!runId) return <p role="alert">Choose a clip from the library.</p>
  return <ClipPage key={runId} runId={runId} />
}

function ClipPage({ runId }: { runId: string }) {
  const recording = useQuery(runQuery(runId)).data?.source_metadata.origin?.scan_id
  return (
    <section aria-labelledby="clip-heading">
      {recording
        ? <Link className="text-sm text-muted-foreground hover:text-ink" to={`/recordings/${encodeURIComponent(recording)}`}>← Back to recording</Link>
        : <Link className="text-sm text-muted-foreground hover:text-ink" to="/clips">← All clips</Link>}
      <h1 id="clip-heading" className="my-4 text-3xl font-medium tracking-tight">Clip review</h1>
      <ClipReview runId={runId} />
    </section>
  )
}

// A clip's player, details and owner decision, loaded by run ID. The review queue reuses it with shortcuts on.
export function ClipReview({ runId, shortcuts = false, onDecided }: { runId: string; shortcuts?: boolean; onDecided?: () => void }) {
  const query = useQuery(clipQuery(runId))
  return <>
    {query.isPending && <p role="status" className="text-muted-foreground">Loading revision…</p>}
    <QueryError query={query} what="this clip" />
    {query.data && <ClipInspector clip={query.data} runId={runId} shortcuts={shortcuts} onDecided={onDecided}
      refresh={async () => (await query.refetch({ throwOnError: true })).data} />}
  </>
}

function ClipInspector({ clip, runId, refresh, shortcuts, onDecided }: {
  clip: ClipDetail; runId: string; refresh: () => Promise<ClipDetail | undefined>; shortcuts: boolean; onDecided?: () => void
}) {
  const [opened, setOpened] = useState(clip.current_revision_id)
  const [loadedRevision, setLoadedRevision] = useState<number>()
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [changing, setChanging] = useState(false)
  const navigate = useNavigate()
  const edits = useQuery(clipEditsQuery(runId))
  const cache = useQueryClient()
  const run = useQuery(runQuery(runId))
  const notify = useToast()
  const decision = useMutation({
    mutationFn: async (action: ReviewAction) => {
      const latest = await refresh()
      if (!latest || latest.current_revision_id !== opened || latest.state !== clipCompleteState) throw new ApiError(conflicts)
      await reviewClip(runId, opened, action)
    },
    onSuccess: (_, action) => {
      notify({ text: reviewToasts[action] })
      setChanging(false)
      onDecided?.()
    },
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
  const blocked = !current || clip.state !== clipCompleteState || loadedRevision !== opened || decision.isPending || unconfirmed
  const canDecide = (action: ReviewAction) => action === 'changes_requested'
    ? current && !decision.isPending && !unconfirmed
    : !blocked && lastReview?.action !== action
  // Request changes opens the edit form; the form records the review and queues the re-render.
  const act = (action: ReviewAction) => action === 'changes_requested' ? setEditing(true) : decision.mutate(action)
  const pendingEdit = edits.data?.requests.find(isPendingEdit)
  // An approved or rejected revision shows its decision; the buttons return only when the owner changes it.
  const settledAction = lastReview?.action === 'approve' || lastReview?.action === 'reject' ? lastReview.action
    : clip.approved_revision_id === opened ? 'approve' : undefined
  const settled = current && !changing && settledAction
    ? { action: settledAction, at: lastReview?.action === settledAction ? lastReview.created_at : undefined } : undefined
  const open = (id: number) => {
    setLoadedRevision(undefined)
    setOpened(id)
    decision.reset()
  }

  useEffect(() => {
    if (!shortcuts) return
    function handleKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      const action = reviewKeys[event.key.toLowerCase()]
      if (!action || !canDecide(action) || editing || settled) return
      event.preventDefault()
      act(action)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  return (
    <div className="grid gap-8">
      <div className="grid items-start gap-6 border-t border-line pt-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {revision ? <ClipVideo key={revision.id} id={revision.artifact_id} onReady={(ready) => setLoadedRevision(ready ? opened : undefined)} /> :
          <p className="p-5 text-muted-foreground">This revision has no playable render.</p>}
        <div className="grid gap-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-medium">{revision?.decision?.title || 'Rendered clip'}</h2>
              {credit?.creator && <p className="mt-1 text-sm text-muted-foreground">{credit.creator}</p>}
              {source && <a className="mt-1 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-ink hover:underline" href={source} target="_blank" rel="noreferrer">Open original source ↗</a>}
            </div>
            {revision && <Button asChild variant="outline" size="sm">
              <a href={artifactUrl(revision.artifact_id)} download={downloadName(revision)}><Download aria-hidden="true" />Download</a>
            </Button>}
          </div>
          <label className="text-sm">Opened revision<Select value={String(opened)} disabled={decision.isPending}
            options={clip.revisions.map((item) => ({
              value: String(item.id),
              label: `Revision ${revisionNumber(item.revision)}${item.id === clip.current_revision_id ? ' (current)' : ''}`,
            }))}
            onChange={(value) => open(Number(value))} /></label>
          {!current && <div className="rounded-md border border-line-hover p-3 text-sm" role="status">
            <p>The opened revision is older than the current render.</p>
            <button type="button" className="mt-2 font-medium text-ink" onClick={() => open(clip.current_revision_id)}>Open current revision</button>
          </div>}
          {revision && <EditorialDetails revision={revision} />}
          {pendingEdit && <p role="status" className="rounded-md border border-line-hover p-3 text-sm">Rendering revision {revisionNumber(pendingEdit.revision)} with your changes. This version stays playable until it is ready.</p>}
          {clip.state !== clipCompleteState && !pendingEdit && <p className="text-sm text-muted-foreground">Review opens after the run completes assessment.</p>}
          {settled && <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-white/[0.04] px-4 py-3" role="status">
            <p className="flex items-center gap-2 text-sm">
              <span className="status-dot" data-tone={settled.action === 'approve' ? 'live' : 'neutral'} aria-hidden="true" />
              <span><span className="font-medium">{settled.action === 'approve' ? 'Approved' : 'Rejected'}</span>
                <span className="text-muted-foreground"> · Revision {revision ? revisionNumber(revision.revision) : ''}{settled.at && ` · ${dateLabel(settled.at)}`}</span></span>
            </p>
            <Button variant="outline" size="sm" type="button" onClick={() => setChanging(true)}>Change decision</Button>
          </div>}
          {!settled && <div className="flex flex-wrap gap-2" aria-label="Owner decision">
            {(Object.keys(reviewLabels) as ReviewAction[]).map((action) => <Button
              variant={action === 'approve' ? 'default' : 'outline'} type="button" key={action}
              disabled={!canDecide(action)} onClick={() => act(action)}
              aria-keyshortcuts={shortcuts ? shortcutFor[action] : undefined}
            >{reviewLabels[action]}{shortcuts && <kbd className="keycap ml-1">{shortcutFor[action]}</kbd>}</Button>)}
            {changing && <Button variant="ghost" type="button" onClick={() => setChanging(false)}>Cancel</Button>}
          </div>}
          {decision.error instanceof ApiError && decision.error.status === conflicts && !decision.error.detail
            ? <FieldError message="The backend refused the decision because this revision or its run changed. Refresh, check the current revision, then decide again." />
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
          {!!edits.data?.requests.length && <EditHistory requests={edits.data.requests} open={(id) => clip.revisions.some(item => item.id === id) && open(id)} />}
          {!shortcuts && <div><DeleteButton kind="clip" id={runId} name={revision?.decision?.title || 'this clip'} size="sm"
            consequence="Removes every rendered version of this clip from the library. The source and the clip job history stay."
            onDeleted={() => void navigate('/clips')} /></div>}
        </div>
      </div>
      {clip.revisions.length > 1 && <RevisionCompare clip={clip} />}
      <EditDialog runId={runId} revisionId={opened} open={editing} setOpen={setEditing}
        canReview={current && clip.state === clipCompleteState && !unconfirmed && lastReview?.action !== 'changes_requested'} onSubmitted={onDecided} />
    </div>
  )
}

const editStates: Record<string, string> = { queued: 'Queued', running: 'Rendering', done: 'Ready', failed: 'Failed', cancelled: 'Cancelled' }

// The owner's edit requests with their render state; a published one opens its revision.
function EditHistory({ requests, open }: { requests: EditRequest[]; open: (revisionId: number) => void }) {
  return <div>
    <h3 className="font-medium">Edit requests</h3>
    <ol className="mt-2 divide-y divide-line">
      {requests.map(request => {
        const changed = Object.keys(request.changes).map(key => sentence(key)).join(', ')
        return <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm" key={request.id}>
          <span>Revision {revisionNumber(request.revision)} · {editStates[request.state] ?? sentence(request.state)}
            {changed && <span className="block text-xs text-muted-foreground">{changed} · {dateLabel(request.created_at)}</span>}</span>
          {request.published_revision_id !== null && <button type="button" className="text-sm text-primary hover:underline" onClick={() => open(request.published_revision_id!)}>Open revision {revisionNumber(request.revision)}</button>}
        </li>
      })}
    </ol>
  </div>
}

function downloadName(revision: Revision) {
  const title = (revision.decision?.title || 'clip').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${title || 'clip'}-revision-${revisionNumber(revision.revision)}.mp4`
}

// Why the editor kept the moment, how it judged the render, and the raw technical checks.
function EditorialDetails({ revision }: { revision: Revision }) {
  const { decision, assessment, technical } = revision
  return <div className="grid gap-4">
    {decision && <div>
      <h3 className="font-medium">Editorial decision</h3>
      <p className="text-sm text-muted-foreground">{[decision.disposition && sentence(decision.disposition), decision.layout && sentence(label(decision.layout))].filter(Boolean).join(' · ') || 'No decision recorded'}</p>
      {decision.reason && <p className="mt-1 text-sm">{decision.reason}</p>}
    </div>}
    {assessment && <div>
      <h3 className="font-medium">Assessment</h3>
      {assessment.outcome && <p className="text-sm text-muted-foreground">{sentence(assessment.outcome)}</p>}
      {assessment.reason && <p className="mt-1 text-sm">{assessment.reason}</p>}
    </div>}
    {technical && Object.keys(technical).length > 0 && <Collapsible>
      <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-ink">Technical checks
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 text-sm">
          {Object.entries(technical).map(([key, value]) => <div className="contents" key={key}>
            <dt className="text-muted-foreground">{sentence(key)}</dt>
            <dd className="wrap-anywhere tabular-nums">{technicalValue(key, value)}</dd>
          </div>)}
        </dl>
      </CollapsibleContent>
    </Collapsible>}
  </div>
}

function technicalValue(key: string, value: unknown) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number' && key.endsWith('_ms')) return `${(value / 1000).toFixed(1)} s`
  if (typeof value === 'number' || typeof value === 'string') return String(value)
  return JSON.stringify(value)
}

// Two revisions side by side, each with its own player and editorial summary, before deciding on the current one.
function RevisionCompare({ clip }: { clip: ClipDetail }) {
  const ordered = clip.revisions.toSorted((a, b) => a.revision - b.revision)
  const [left, setLeft] = useState(ordered.at(-2)?.id ?? ordered[0].id)
  const [right, setRight] = useState(clip.current_revision_id)
  const options = ordered.map(item => ({
    value: String(item.id),
    label: `Revision ${revisionNumber(item.revision)}${item.id === clip.current_revision_id ? ' (current)' : ''}`,
  }))
  return (
    <Collapsible className="border-t border-line pt-5">
      <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-lg font-medium text-ink">Compare revisions
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-4 grid gap-6 md:grid-cols-2">
        {[{ id: left, set: setLeft, name: 'Left revision' }, { id: right, set: setRight, name: 'Right revision' }].map(side => {
          const item = clip.revisions.find(revision => revision.id === side.id)
          return <div className="grid content-start gap-3" key={side.name} role="group" aria-label={side.name}>
            <Select aria-label={side.name} value={String(side.id)} options={options} onChange={(value) => side.set(Number(value))} className="mt-0" />
            {item && <ClipVideo key={item.id} id={item.artifact_id} onReady={() => undefined} />}
            {item && <EditorialDetails revision={item} />}
          </div>
        })}
      </CollapsibleContent>
    </Collapsible>
  )
}

function ClipVideo({ id, onReady }: { id: string; onReady: (ready: boolean) => void }) {
  const [format, setFormat] = useState<'video' | 'image' | 'unavailable'>('video')
  const [attempt, setAttempt] = useState(0)
  return (
    <figure className="grid min-h-64 place-items-center rounded-lg border border-line bg-panel p-4">
      {format === 'video' && <VideoPlayer key={attempt} className="w-[min(100%,calc(65dvh*9/16))]" aspectRatio="9/16" source={{ file: artifactUrl(id) }}
        title="Opened clip render" onReady={() => onReady(true)} onFailed={() => { setFormat('image'); onReady(false) }} />}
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
