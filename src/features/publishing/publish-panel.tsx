import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowUpRight, Plus } from 'lucide-react'
import { CommandError, FieldError, QueryError, ReadNotice } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { dateLabel } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import {
  cancelPublication, confirmPublication, publicationsQuery, publishDraftQuery, publishingQuery, queuePublications, retryPublication,
  schedulePublication,
  activePublicationStates, type Channel, type Publication, type PublishDraft, type Visibility,
} from './api'
import { ChannelPicker } from './channel-picker'
import { TagEditor } from './tag-editor'
import { isScheduled, liveChannels, localInputValue, publicationStatus, shortUrl, visibilityOptions } from './presentation'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const titleMaximum = 100
// The credit line and its separating blank line take room from YouTube's 5000-character description.
const descriptionMaximum = 4500

// Publishing on the clip page: what was sent where, and a form for the approved revision.
export function PublishPanel({ runId, approved }: { runId: string; approved: boolean }) {
  const [open, setOpen] = useState(false)
  const publications = useQuery(publicationsQuery(runId))
  const channels = useQuery(publishingQuery)
  const live = liveChannels(channels.data)
  const shown = publications.data?.filter((item) => item.state !== 'cancelled') ?? []
  // Another channel is offered only while one exists that doesn't have this clip yet.
  const unusedChannel = live.some((channel) => !shown.some((item) => item.channel_id === channel.id))
  if (!approved && !shown.length) return null
  return <div className="grid gap-3">
    <h3 className="font-medium">Publish</h3>
    <ReadNotice query={publications} what="uploads" />
    {shown.length > 0 && <ol className="publish-list">
      {shown.map((publication) => <PublicationRow key={publication.id} publication={publication} />)}
    </ol>}
    {approved && channels.data && !live.length && <p className="text-sm text-muted-foreground">
      <Link className="text-ink hover:underline" to="/settings/publishing">Connect a YouTube channel</Link> to publish this clip.
    </p>}
    {approved && unusedChannel && (shown.length
      ? <Button type="button" size="sm" variant="ghost" className="justify-self-start px-2 text-muted-foreground hover:text-ink"
        onClick={() => setOpen(true)}><Plus aria-hidden="true" />Publish to another channel</Button>
      : <Button type="button" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        <PlatformMark platform="youtube" size={16} />Publish to YouTube</Button>)}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-medium">Publish to YouTube</DialogTitle>
          <DialogDescription>Uploads the approved version exactly as it is. Later edits don’t change it.</DialogDescription>
        </DialogHeader>
        {open && <DraftLoader runId={runId} done={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  </div>
}

function DraftLoader({ runId, done }: { runId: string; done: () => void }) {
  const draft = useQuery({ ...publishDraftQuery(runId), staleTime: 0 })
  const channels = useQuery(publishingQuery)
  return <>
    {draft.isPending && <p role="status" className="text-sm text-muted-foreground">Preparing the upload…</p>}
    <QueryError query={draft} what="the upload details" />
    {draft.data && channels.data && <PublishForm draft={draft.data} channels={liveChannels(channels.data)} done={done} />}
  </>
}

function PublishForm({ draft, channels, done }: { draft: PublishDraft; channels: Channel[]; done: () => void }) {
  const firstChannel = draft.suggested_channel_id ?? draft.drafts.find((item) => !draft.channel_ids_used.includes(item.channel_id))?.channel_id ?? draft.drafts[0]?.channel_id
  const [channelId, setChannelId] = useState(firstChannel)
  const proposed = draft.drafts.find((item) => item.channel_id === channelId)?.metadata
  const [visibility, setVisibility] = useState<Visibility | undefined>(undefined)
  const [tags, setTags] = useState<string[]>(proposed?.tags ?? [])
  const [alsoHere, setAlsoHere] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [earliest] = useState(() => localInputValue(new Date()))
  const [publishAt, setPublishAt] = useState(() => localInputValue(new Date(Date.now() + 60 * 60 * 1000)))
  const [validation, setValidation] = useState('')
  const [requestKey] = useState(() => crypto.randomUUID())
  const cache = useQueryClient()
  const notify = useToast()
  const alreadyThere = channelId !== undefined && draft.channel_ids_used.includes(channelId)
  const elsewhere = draft.channel_ids_used.some((id) => id !== channelId)
  const publish = useMutation({
    mutationFn: (request: Parameters<typeof queuePublications>) => queuePublications(...request),
    onSuccess: () => {
      const channel = channels.find((item) => item.id === channelId)?.title ?? 'YouTube'
      notify({ text: scheduling ? `Scheduled for ${channel}` : `Queued for ${channel}` })
      done()
    },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (channelId === undefined) return
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title') ?? '').trim()
    if (!title) return setValidation('Add a title.')
    if (/[<>]/.test(title + String(fields.get('description') ?? ''))) return setValidation('YouTube doesn’t allow < or > in the title or description.')
    if (elsewhere && !alsoHere) return setValidation('Confirm that this clip should go to a second channel.')
    const scheduledAt = scheduling ? new Date(publishAt) : undefined
    if (scheduledAt && (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) return setValidation('Choose a time in the future.')
    setValidation('')
    publish.mutate([[{
      run_id: draft.run_id,
      revision_id: draft.revision_id,
      channel_id: channelId,
      metadata: {
        title,
        description: String(fields.get('description') ?? '').trim(),
        tags,
        visibility: visibility ?? proposed?.visibility ?? 'private',
      },
      ...(scheduledAt ? { publish_at: scheduledAt.toISOString() } : {}),
    }], `${requestKey}-${channelId}`, elsewhere])
  }

  if (!proposed) return <p className="text-sm text-muted-foreground">Connect a YouTube channel first.</p>
  return <form className="grid gap-4" onSubmit={submit} aria-label="Publish to YouTube" key={channelId}>
    <div className="grid gap-1 text-sm">
      <span>Channel</span>
      <ChannelPicker channels={channels.filter((channel) => draft.drafts.some((item) => item.channel_id === channel.id))}
        value={channelId} suggested={draft.suggested_channel_id} used={draft.channel_ids_used}
        onChange={(id) => {
          setChannelId(id)
          setVisibility(undefined)
          setAlsoHere(false)
          setTags(draft.drafts.find((item) => item.channel_id === id)?.metadata.tags ?? [])
        }} />
    </div>
    {alreadyThere && <p className="text-sm text-muted-foreground">This clip is already on this channel or on its way there.</p>}
    <label className="grid gap-1 text-sm">Title<Input name="title" maxLength={titleMaximum} required defaultValue={proposed.title} /></label>
    <label className="grid gap-1 text-sm">Description<Textarea name="description" maxLength={descriptionMaximum} defaultValue={proposed.description} rows={6} />
      <span className="text-xs text-muted-foreground">Written from the AI editor’s notes. The last line credits the streamer and links the stream; keep it when you edit.</span>
    </label>
    <TagEditor tags={tags} suggested={proposed.tags} onChange={setTags} />
    <label className="grid gap-1 text-sm">Visibility
      <Select value={visibility ?? proposed.visibility} onChange={(value) => setVisibility(value as Visibility)} options={visibilityOptions} className="mt-0" />
    </label>
    {elsewhere && !alreadyThere && <label className="flex items-start gap-2 text-sm">
      <Checkbox checked={alsoHere} onCheckedChange={(checked) => setAlsoHere(checked === true)} className="mt-0.5" />
      <span>Also post it here. YouTube may treat the same clip on several channels as reused content.</span>
    </label>}
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm">When</legend>
      <div className="layout-segmented justify-self-start" role="radiogroup" aria-label="When">
        <button type="button" role="radio" className="layout-toggle px-3" aria-checked={!scheduling} aria-pressed={!scheduling} onClick={() => setScheduling(false)}>Now</button>
        <button type="button" role="radio" className="layout-toggle px-3" aria-checked={scheduling} aria-pressed={scheduling} onClick={() => setScheduling(true)}>Schedule</button>
      </div>
      {scheduling && <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Publish at</span>
        <Input type="datetime-local" value={publishAt} min={earliest} onChange={(event) => setPublishAt(event.target.value)} className="justify-self-start" />
        <span className="text-xs text-muted-foreground">ClipFarm uploads it then, in your time zone. Keep ClipFarm running until it goes out.</span>
      </label>}
    </fieldset>
    <FieldError message={validation} />
    <CommandError error={publish.error} />
    <Button type="submit" className="justify-self-start" disabled={publish.isPending || alreadyThere}>
      {publish.isPending ? 'Queueing…' : scheduling ? 'Schedule' : 'Publish'}</Button>
  </form>
}

// How far an upload has got: a filling bar while bytes go out, a moving one while it waits or YouTube processes.
function UploadProgress({ publication }: { publication: Publication }) {
  const size = publication.size_bytes
  const share = publication.state === 'uploading' && size ? Math.floor(publication.bytes_sent / size * 100) : undefined
  return <div className="publish-progress" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={share} data-indeterminate={share === undefined || undefined}>
    <span style={share === undefined ? undefined : { width: `${share}%` }} />
  </div>
}

function PublicationRow({ publication }: { publication: Publication }) {
  const [videoUrl, setVideoUrl] = useState('')
  const cache = useQueryClient()
  const notify = useToast()
  const action = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => notify({ text: 'Upload updated', tone: 'info' }),
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })
  const problem = publication.state === 'failed' || publication.state === 'unconfirmed'
  return <li className="publish-row">
    <PlatformMark platform="youtube" size={18} />
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-sm font-medium">{publication.channel_title ?? 'YouTube'}</span>
        {publication.state === 'published' && publication.video_id && <a className="publish-open" href={shortUrl(publication.video_id)}
          target="_blank" rel="noreferrer" aria-label="Open on YouTube" title="Open on YouTube"><ArrowUpRight aria-hidden="true" /></a>}
      </div>
      <p role="status" className={problem ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
        {publicationStatus(publication)}<span className="text-muted-foreground"> · {dateLabel(publication.published_at ?? publication.created_at)}</span>
      </p>
      {activePublicationStates.has(publication.state) && !isScheduled(publication) && <UploadProgress publication={publication} />}
      {publication.state === 'unconfirmed' && <div className="grid gap-2 pt-1">
        <Input aria-label="Link to the Short, if it is on your channel" placeholder="Link to the Short, if it’s there" value={videoUrl}
          onChange={(event) => setVideoUrl(event.target.value)} className="h-8" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" type="button" disabled={action.isPending}
            onClick={() => action.mutate(() => confirmPublication(publication.id, true, videoUrl.trim()))}>It’s on my channel</Button>
          <Button size="sm" variant="outline" type="button" disabled={action.isPending}
            onClick={() => action.mutate(() => confirmPublication(publication.id, false))}>It isn’t, upload again</Button>
        </div>
      </div>}
      {(publication.state === 'failed' || publication.state === 'queued') && <div className="flex flex-wrap gap-1">
        {publication.state === 'failed' && <Button size="sm" variant="ghost" type="button" className="h-7 px-2" disabled={action.isPending}
          onClick={() => action.mutate(() => retryPublication(publication.id))}>Try again</Button>}
        {isScheduled(publication) && <Button size="sm" variant="ghost" type="button" className="h-7 px-2" disabled={action.isPending}
          onClick={() => action.mutate(() => schedulePublication(publication.id, null))}>Publish now</Button>}
        <Button size="sm" variant="ghost" type="button" className="h-7 px-2 text-muted-foreground" disabled={action.isPending}
          onClick={() => action.mutate(() => cancelPublication(publication.id))}>Cancel upload</Button>
      </div>}
      <CommandError error={action.error} />
    </div>
  </li>
}
