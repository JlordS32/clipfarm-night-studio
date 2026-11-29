import { useEffect, useRef, useState } from 'react'
import { ClipReviewSkeleton } from './clip-skeletons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MediaPlayerInstance } from '@vidstack/react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ArrowUpRight, ChevronDown, Download } from 'lucide-react'
import { ApiError } from '../../shared/api'
import { CommandError, FieldError, QueryError, ReadNotice, WorkspaceNotice } from '../../shared/feedback'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { dateLabel, externalUrl, sentence } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { isTyping } from '../../shared/keyboard'
import { useToast } from '../../shared/use-toast'
import { runQuery } from '../runs'
import { ProfileAvatar, streamersQuery } from '../streamers'
import { DeleteButton, restoreClips } from '../storage'
import { PublishPanel, usePublishedChannels } from '../publishing'
import { artifactUrl, clipCompleteState, clipEditsQuery, clipQuery, isPendingEdit, reviewClip, type ClipDetail, type EditRequest, type ReviewAction } from './api'
import { EditDialog } from './edit-dialog'
import { revisionNumber, sourceAtClip } from './presentation'
import { RevisionCompare } from './revision-compare'
import { ClipVideo, EditorialDetails } from './revision-preview'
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
const deleteConsequence = 'Moves this clip to the archive: it leaves Review and the gallery but keeps its files. Restore it from Archive, or delete it for good there to free space.'


export function ClipPlayback() {
  const { runId } = useParams()
  if (!runId) return <p role="alert">Choose a clip from the library.</p>
  return <ClipPage key={runId} runId={runId} />
}

function ClipPage({ runId }: { runId: string }) {
  const recording = useQuery(runQuery(runId)).data?.source_metadata.origin?.scan_id
  const { state } = useLocation()
  const gallerySearch: unknown = state?.gallerySearch
  const reviewSearch: unknown = state?.reviewSearch
  const fromGallery = typeof gallerySearch === 'string'
  const fromReview = typeof reviewSearch === 'string'
  const backClass = 'text-sm text-muted-foreground hover:text-ink'
  return (
    <section aria-labelledby="clip-heading">
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {fromGallery && <Link className={backClass} to={{ pathname: '/gallery', search: gallerySearch }}>← Back to Gallery</Link>}
        {fromReview && <Link className={backClass} to={{ pathname: '/review', search: reviewSearch }}>← Back to Review</Link>}
        {recording
          ? <Link className={backClass} to={`/recordings/${encodeURIComponent(recording)}`}>{fromGallery || fromReview ? 'Open recording' : '← Back to recording'}</Link>
          : !fromGallery && !fromReview && <Link className={backClass} to="/review">← Review</Link>}
      </div>
      <h1 id="clip-heading" className="my-4 text-3xl font-medium tracking-tight">Clip review</h1>
      <ClipReview runId={runId} />
    </section>
  )
}

// A clip's player, details and owner decision, loaded by run ID. The review queue reuses it with shortcuts on.
type ClipReviewProps = { runId: string; onDeleted?: (runId: string) => void; onDecided?: () => void }

export function ClipReview({ runId, onDeleted, onDecided }: ClipReviewProps) {
  const query = useQuery(clipQuery(runId))
  return <>
    {query.isPending && <ClipReviewSkeleton />}
    <QueryError query={query} what="this clip" />
    {query.data && <ClipInspector clip={query.data} runId={runId} onDeleted={onDeleted} onDecided={onDecided}
      refresh={async () => (await query.refetch({ throwOnError: true })).data} />}
  </>
}

function ClipInspector({ clip, runId, refresh, onDeleted, onDecided }: ClipReviewProps & {
  clip: ClipDetail; refresh: () => Promise<ClipDetail | undefined>
}) {
  const inQueue = Boolean(onDeleted)
  const [opened, setOpened] = useState(clip.current_revision_id)
  const [loadedRevision, setLoadedRevision] = useState<number>()
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [changing, setChanging] = useState(false)
  const player = useRef<MediaPlayerInstance>(null)
  const navigate = useNavigate()
  const location = useLocation()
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
  const clipName = revision?.decision?.title || 'this clip'
  const current = clip.current_revision_id === opened
  const credit = run.data?.source_metadata.credit
  const sourceLink = externalUrl(credit?.original_url ?? run.data?.source_metadata.video_link?.url)
  // The clip starts this far into the original video: its window's start plus the cut's start inside the window.
  const windowStartMs = run.data?.source_metadata.video_link?.start_ms ?? undefined
  const clipStartMs = revision?.decision?.start_ms
  const source = sourceLink && sourceAtClip(sourceLink, windowStartMs !== undefined && clipStartMs !== undefined ? windowStartMs + clipStartMs : undefined)
  const scanId = run.data?.source_metadata.origin?.scan_id
  const profileId = run.data?.profile_id ?? run.data?.source_metadata.profile_id
  const profiles = useQuery({ ...streamersQuery, enabled: Boolean(profileId) })
  const profile = profiles.data?.find((item) => item.id === profileId)
  const profileName = profile?.name
  const lastReview = clip.reviews.findLast((review) => review.revision_id === opened)
  const publishedOn = usePublishedChannels(runId)
  // Deleting here never touches YouTube, so a clip that is already there says so before it goes.
  const consequence = publishedOn.length
    ? `${deleteConsequence} It stays on YouTube (${publishedOn.join(', ')}); delete it there yourself if you want it gone.`
    : deleteConsequence
  const blocked = !current || clip.state !== clipCompleteState || loadedRevision !== opened || decision.isPending || unconfirmed
  const canDecide = (action: ReviewAction) => action === 'changes_requested'
    ? current && !decision.isPending && !unconfirmed
    : !blocked && lastReview?.action !== action
  // Request changes opens the edit form; the form records the review and queues the re-render.
  const act = (action: ReviewAction) => action === 'changes_requested' ? setEditing(true) : decision.mutate(action)
  const editRequests = edits.data?.requests ?? []
  const pendingEdit = editRequests.find(isPendingEdit)
  // An approved or rejected revision shows its decision; the buttons return only when the owner changes it.
  const settledAction = lastReview?.action === 'approve' || lastReview?.action === 'reject' ? lastReview.action
    : clip.approved_revision_id === opened ? 'approve' : undefined
  const settled = current && settledAction
    ? { action: settledAction, at: lastReview?.action === settledAction ? lastReview.created_at : undefined } : undefined
  const settledLabel = settled?.action === 'approve' ? 'Approved' : 'Rejected'
  const open = (id: number) => {
    setLoadedRevision(undefined)
    setOpened(id)
    setChanging(false)
    decision.reset()
  }

  useEffect(() => {
    if (!inQueue) return
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      const action = reviewKeys[event.key.toLowerCase()]
      if (!action || !canDecide(action) || editing || (settled && (!changing || settled.action === action))) return
      event.preventDefault()
      act(action)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  return (
    <article className="clip-review">
      <header className="clip-review-header">
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">{revision?.decision?.title || 'Rendered clip'}</h2>
          {run.data?.pass_recovery?.action === 'make_clip' &&
            <p className="mt-1 text-sm text-status-wait">Made over the editor’s pass</p>}
          {(credit?.creator || source || profileId) && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {profileId
              ? <Link className="inline-flex items-center gap-2 hover:text-ink hover:underline" to={`/streamers/${encodeURIComponent(profileId)}`}>
                <ProfileAvatar compact name={profileName ?? credit?.creator ?? 'Streamer'} url={profile?.avatar_url} platform={profile?.provider} />
                {profileName ?? credit?.creator ?? 'Streamer'}
              </Link>
              : credit?.creator && <span>{credit.creator}</span>}
            {source && <a className="inline-flex items-center gap-1 hover:text-ink hover:underline" href={source} target="_blank" rel="noreferrer">
              Original source <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>}
          </div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {inQueue && <Button asChild variant="outline" size="sm">
            <Link to={`/clips/${encodeURIComponent(runId)}`} state={{ reviewSearch: location.search }}>Open clip page</Link>
          </Button>}
          {scanId && <Button asChild size="sm">
            <Link to={`/recordings/${encodeURIComponent(scanId)}`}>Open recording</Link>
          </Button>}
          {revision && <Button asChild variant="outline" size="sm">
            <a href={artifactUrl(revision.artifact_id)} download={downloadName(revision)}><Download aria-hidden="true" />Download</a>
          </Button>}
          {onDeleted && <DeleteButton kind="clip" id={runId} name={clipName} consequence={consequence} menuLabel="More clip actions"
            onDeleted={() => onDeleted(runId)} />}
        </div>
      </header>

      {clip.archived_at && <ArchivedNotice runId={runId} archivedAt={clip.archived_at} />}
      <div className="clip-review-body">
          <div className="clip-decisions clip-inspector-section grid gap-3">
            {settled && <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="grid gap-1">
                {changing && <h3 className="font-medium">Change decision</h3>}
                <p className={changing ? 'flex items-center gap-2 text-sm text-muted-foreground' : 'flex items-center gap-2 font-medium'} role="status">
                  <span className="status-dot" data-tone={settled.action === 'approve' ? 'live' : 'neutral'} aria-hidden="true" />
                  {changing ? `Currently ${settledLabel.toLowerCase()}` : settledLabel}
                </p>
                {!changing && settled.at && <p className="text-xs text-muted-foreground">{dateLabel(settled.at)}</p>}
              </div>
              <Button variant={changing ? 'ghost' : 'outline'} size="sm" type="button" onClick={() => setChanging(!changing)}>
                {changing ? 'Cancel' : 'Change decision'}
              </Button>
            </div>}
            {(!settled || changing) && <div className="flex flex-wrap gap-1.5" role="group" aria-label="Owner decision">
              {(Object.keys(reviewLabels) as ReviewAction[]).filter(action => action !== settled?.action).map((action) => <Button
                variant={action === 'approve' ? 'default' : 'outline'} size="sm" className="h-9 gap-1.5 px-2.5" type="button" key={action}
                disabled={!canDecide(action)} onClick={() => act(action)}
                aria-keyshortcuts={inQueue ? shortcutFor[action] : undefined}
              >{reviewLabels[action]}{inQueue && <kbd className={action === 'approve' ? 'keycap clip-approve-key' : 'keycap'} aria-hidden="true">{shortcutFor[action]}</kbd>}</Button>)}
            </div>}
            {pendingEdit && <p role="status" className="text-sm text-muted-foreground">Rendering revision {revisionNumber(pendingEdit.revision)} with your changes. This version stays playable until it is ready.</p>}
            {clip.state !== clipCompleteState && !pendingEdit && <p className="text-sm text-muted-foreground">Review opens after the run completes assessment.</p>}
            {decision.error instanceof ApiError && decision.error.status === conflicts && !decision.error.detail
              ? <FieldError message="This clip changed since you opened it. Refresh to see the latest version, then decide again." />
              : <CommandError error={decision.error} />}
            {unconfirmed && <Button variant="outline" type="button" className="justify-self-start" onClick={() => {
              void refresh().then(() => { setUnconfirmed(false); decision.reset() }, () => undefined)
            }}>Refresh history before trying again</Button>}
          </div>

        <div className="clip-stage">
          {revision ? <SectionErrorBoundary key={revision.id} what="the clip player"><ClipVideo id={revision.artifact_id} playerRef={player}
            onReady={(ready) => setLoadedRevision(ready ? opened : undefined)} /></SectionErrorBoundary> :
            <p className="p-5 text-muted-foreground">This revision has no playable render.</p>}
        </div>

        <div className="clip-inspector">
          <div className="clip-inspector-section grid gap-3">
            <div className="grid gap-1 empty:hidden">
              <ReadNotice query={run} what="source details" />
              <ReadNotice query={edits} what="edit history" />
            </div>
            <label className="text-sm font-medium">Opened revision<Select value={String(opened)} disabled={decision.isPending}
              options={clip.revisions.map((item) => ({
                value: String(item.id),
                label: `Revision ${revisionNumber(item.revision)}${item.id === clip.current_revision_id ? ' (current)' : ''}`,
              }))}
              onChange={(value) => open(Number(value))} /></label>
            {!current && <div className="text-sm" role="status">
              <p className="text-muted-foreground">You're viewing an older revision.</p>
              <button type="button" className="mt-2 font-medium text-ink hover:underline" onClick={() => open(clip.current_revision_id)}>Open current revision</button>
            </div>}
            {clip.revisions.length > 1 && <RevisionCompare clip={clip} title={revision?.decision?.title} onOpen={() => {
              if (player.current && !player.current.paused) void player.current.pause().catch(() => undefined)
            }} />}
          </div>

          <SectionErrorBoundary what="publishing"><div className="clip-inspector-section empty:hidden">
            <PublishPanel runId={runId} approved={clip.approved_revision_id !== null && clip.approved_revision_id === clip.current_revision_id} />
          </div></SectionErrorBoundary>
          {revision && <EditorialDetails revision={revision} className="clip-inspector-section" />}
          <Collapsible className="clip-inspector-section">
            <CollapsibleTrigger className="clip-disclosure group">Review history
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsibleContent>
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
              {!!editRequests.length && <EditHistory requests={editRequests} open={(id) => clip.revisions.some(item => item.id === id) && open(id)} />}
            </CollapsibleContent>
          </Collapsible>
          {!inQueue && <div className="clip-inspector-section"><DeleteButton kind="clip" id={runId} name={clipName} size="sm"
            consequence={consequence}
            onDeleted={() => void navigate('/review')} /></div>}
        </div>
      </div>
      <EditDialog runId={runId} revisionId={opened} open={editing} setOpen={setEditing}
        canReview={current && clip.state === clipCompleteState && !unconfirmed && lastReview?.action !== 'changes_requested'} onSubmitted={onDecided} />
    </article>
  )
}

// An archived clip can be watched, but not reviewed or edited until it is restored.
function ArchivedNotice({ runId, archivedAt }: { runId: string; archivedAt: string }) {
  const cache = useQueryClient()
  const notify = useToast()
  const restore = useMutation({
    mutationFn: () => restoreClips([runId]),
    onSuccess: () => notify({ text: 'Clip restored' }),
    meta: { silentErrors: true },
    onError: () => notify({ tone: 'error', text: 'Couldn’t restore this clip. Try again.' }),
    onSettled: () => Promise.all(['clips', 'storage', 'streamers', 'publishing'].map((key) => cache.invalidateQueries({ queryKey: [key] }))),
  })
  return <WorkspaceNotice tone="quiet" title={`This clip is in the archive since ${dateLabel(archivedAt)}.`}
    action={<Button size="sm" variant="outline" type="button" disabled={restore.isPending} onClick={() => restore.mutate()}>Restore</Button>}>
    Restore it to review, edit or publish it again.
  </WorkspaceNotice>
}

const editStates: Record<string, string> = { queued: 'Queued', running: 'Rendering', done: 'Ready', failed: 'Failed', cancelled: 'Cancelled' }

// The owner's edit requests with their render state; a published one opens its revision.
function EditHistory({ requests, open }: { requests: EditRequest[]; open: (revisionId: number) => void }) {
  return <div className="mt-3 border-t border-line pt-3">
    <h3 className="text-sm font-medium">Edit requests</h3>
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
