import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, X } from 'lucide-react'
import { apiErrorMessage } from '../../shared/api'
import { CommandError, FieldError, QueryError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { useToast } from '../../shared/use-toast'
import { runQuery } from '../runs'
import { WebcamBoxDrawer, type WebcamBox } from '../recordings'
import { artifactUrl, clipEditsQuery, reviewClip, submitEdit, type CaptionCue, type EditInputs, type EditPayload } from './api'
import { layoutNames } from './presentation'
import { TrimEditor, type Range } from './trim-editor'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const millisecondsPerSecond = 1000
const minimumCueMs = 10
// Older backends omit the edit duration limit.
const maximumClipMs = 60_000
// Layouts that place the streamer's camera, so they need a webcam box.
const facecamLayouts = ['react', 'stack']
const webcamScopes: Record<string, string> = {
  clip: 'This clip uses its own webcam box.',
  recording: 'Uses the recording’s webcam box. Change it here if the streamer moved the camera for this clip.',
}
const unavailableReasons: Record<string, string> = {
  source_unavailable: 'The prepared source for this clip is no longer stored, so it cannot be re-rendered. You can still record feedback.',
}

// Cues are often a word apart, so they show tenths of a second.
const cueTime = (ms: number) => `${(ms / millisecondsPerSecond).toFixed(1)} s`

// Request changes: record the feedback, then queue a re-render with the owner's trim, layout, captions and notes.
// The current version stays playable while the new one renders, and the new version needs its own review.
export function EditDialog({ runId, revisionId, open, setOpen, canReview, onSubmitted }: {
  runId: string; revisionId: number; open: boolean; setOpen: (open: boolean) => void; canReview: boolean; onSubmitted?: () => void
}) {
  const inputs = useQuery({ ...clipEditsQuery(runId), enabled: open })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-medium">Request changes</DialogTitle>
          <DialogDescription>Change what you need and render a new version. Only changed fields are sent; the current version stays available.</DialogDescription>
        </DialogHeader>
        {inputs.isPending && <p role="status" className="text-sm text-muted-foreground">Loading the clip's edit settings…</p>}
        <QueryError query={inputs} what="the edit settings" />
        {inputs.data && <EditForm key={inputs.data.current_revision_id} runId={runId} revisionId={revisionId} inputs={inputs.data}
          canReview={canReview} done={() => { setOpen(false); onSubmitted?.() }} />}
      </DialogContent>
    </Dialog>
  )
}

function EditForm({ runId, revisionId, inputs, canReview, done }: {
  runId: string; revisionId: number; inputs: EditInputs; canReview: boolean; done: () => void
}) {
  const cache = useQueryClient()
  const notify = useToast()
  const identity = useCommandIdentity('edit')
  const decision = inputs.current_decision ?? {}
  const [cues, setCues] = useState<CaptionCue[]>(inputs.captions ?? [])
  const [cuesChanged, setCuesChanged] = useState(false)
  const [clearCues, setClearCues] = useState(false)
  const [layout, setLayout] = useState(decision.layout ?? '')
  const [validation, setValidation] = useState('')
  const stale = inputs.current_revision_id !== revisionId
  const duration = inputs.source_duration_ms
  const source = useQuery(runQuery(runId))
  const sourceId = source.data?.source_metadata.media_artifact_id
  const [range, setRange] = useState<Range>([decision.start_ms ?? 0, decision.end_ms ?? duration ?? 0])
  const [webcamBox, setWebcamBox] = useState<WebcamBox | null>(inputs.webcam_box ?? null)
  const [boxChanged, setBoxChanged] = useState(false)
  const [drawingBox, setDrawingBox] = useState(false)
  const editable = inputs.can_edit && !stale
  // A box drawn for this clip makes the facecam layouts available before the server has seen it.
  const layouts = boxChanged
    ? [...new Set([...(inputs.allowed_layouts ?? []), ...facecamLayouts])]
    : inputs.allowed_layouts ?? []

  const submission = useMutation({
    mutationFn: async (payload: EditPayload) => {
      // Edit submission validates the revision independently of the optional review.
      if (canReview) await reviewClip(runId, revisionId, 'changes_requested').catch((error: unknown) => {
        notify({ text: `Couldn't record the review decision. ${apiErrorMessage(error)}`, tone: 'error' })
      })
      return submitEdit(runId, payload, await identity.keyFor(payload))
    },
    onSuccess: (request) => {
      identity.confirmed()
      notify({ text: `Rendering revision ${request.revision + 1} with your changes`, tone: 'info' })
      done()
    },
    onSettled: () => Promise.all(['clips', 'clip-edits', 'runs', 'activity'].map(key => cache.invalidateQueries({ queryKey: [key] }))),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const payload: EditPayload = { expected_revision_id: revisionId }
    const [start, end] = range
    if (start !== decision.start_ms) payload.start_ms = start
    if (end !== decision.end_ms) payload.end_ms = end
    const maxDuration = inputs.max_duration_ms ?? maximumClipMs
    if (end - start > maxDuration) return setValidation(`Keep the clip to ${maxDuration / millisecondsPerSecond} seconds or less.`)
    if (layout && layout !== decision.layout) payload.layout = layout
    // A clip keeps its title unless the owner types a new one; clearing it is not a title.
    const title = String(fields.get('title') ?? '').trim()
    if (!title && decision.title) return setValidation('Give the clip a title.')
    if (title && title !== decision.title) payload.title = title
    const caption = String(fields.get('caption') ?? '')
    if (caption !== (decision.caption ?? '')) payload.caption = caption
    if (clearCues) payload.captions = []
    else if (cuesChanged) payload.captions = cues.filter(cue => cue.text.trim() && cue.end_ms - cue.start_ms >= minimumCueMs)
    const notes = String(fields.get('notes') ?? '').trim()
    if (notes) payload.notes = notes
    if (boxChanged && webcamBox) payload.webcam_box = webcamBox
    if (Object.keys(payload).length === 1) return setValidation('Change something or add a note for the new version.')
    setValidation('')
    submission.mutate(payload)
  }

  if (!editable) return <p className="text-sm text-muted-foreground">
    {stale ? 'A newer version exists. Open the current revision before requesting changes.'
      : unavailableReasons[inputs.reason ?? ''] ?? 'This clip has work in progress. Wait for it to finish before requesting another change.'}
  </p>

  return (
    <form className="grid gap-5" onSubmit={submit} aria-label="Request changes">
      {duration !== undefined && <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Trim</legend>
        <TrimEditor sourceId={sourceId} duration={duration} range={range} setRange={setRange} />
        <ReadNotice query={source} what="the source preview" />
      </fieldset>}
      <fieldset className="grid gap-2" aria-labelledby="edit-webcam">
        <legend id="edit-webcam" className="text-sm font-medium">Webcam</legend>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {boxChanged ? 'New box for this clip only. The recording’s other clips keep theirs.'
              : webcamScopes[inputs.webcam_box_scope ?? ''] ?? 'No webcam box yet. Draw one to use the facecam layouts.'}
          </p>
          <Button variant="outline" size="sm" type="button" disabled={!sourceId} onClick={() => setDrawingBox(true)}>
            {webcamBox ? 'Adjust for this clip' : 'Draw for this clip'}
          </Button>
        </div>
      </fieldset>
      {sourceId && <Dialog open={drawingBox} onOpenChange={setDrawingBox}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-medium">Webcam box for this clip</DialogTitle>
            <DialogDescription>Drag over the streamer’s camera as it appears in this clip. Only this clip uses it.</DialogDescription>
          </DialogHeader>
          <WebcamBoxDrawer source={artifactUrl(sourceId)} initial={webcamBox} pending={false} saveLabel="Use this box"
            onCancel={() => setDrawingBox(false)}
            onSave={(box) => { setWebcamBox(box); setBoxChanged(true); setDrawingBox(false) }} />
        </DialogContent>
      </Dialog>}
      {layouts.length > 0 && <label className="grid gap-1 text-sm">Layout
        <Select value={layout || layouts[0]} onChange={setLayout} className="mt-0"
          options={layouts.map(value => ({ value, label: layoutNames[value] ?? value }))} />
      </label>}
      <label className="grid gap-1 text-sm">Title<Input name="title" maxLength={100} defaultValue={decision.title ?? ''} /></label>
      <label className="grid gap-1 text-sm">Post caption<Textarea name="caption" maxLength={1000} defaultValue={decision.caption ?? ''} /></label>
      <Collapsible className="grid gap-2">
        <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-sm font-medium">
          Timed captions ({cues.length})<ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-3">
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={clearCues} onCheckedChange={(checked) => setClearCues(checked === true)} />Remove all timed captions</label>
          {!clearCues && <ol className="grid max-h-64 gap-1 overflow-y-auto pr-1" aria-label="Caption cues">
            {cues.map((cue, index) => <li key={`${cue.start_ms}-${index}`} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">{cueTime(cue.start_ms)}</span>
              <Input aria-label={`Caption at ${cueTime(cue.start_ms)}`} value={cue.text} maxLength={200} className="h-8"
                onChange={(event) => { setCuesChanged(true); setCues(cues.map((item, at) => at === index ? { ...item, text: event.target.value } : item)) }} />
              <Button size="icon-sm" variant="ghost" type="button" aria-label={`Remove caption at ${cueTime(cue.start_ms)}`}
                onClick={() => { setCuesChanged(true); setCues(cues.filter((_, at) => at !== index)) }}><X aria-hidden="true" /></Button>
            </li>)}
          </ol>}
        </CollapsibleContent>
      </Collapsible>
      <label className="grid gap-1 text-sm">Notes for this version<Textarea name="notes" maxLength={2000} placeholder="What should change, for your own history" /></label>
      <FieldError message={validation} />
      <CommandError error={submission.error} />
      <Button className="justify-self-start" type="submit" disabled={submission.isPending}>{submission.isPending ? 'Queueing…' : 'Render new version'}</Button>
    </form>
  )
}
