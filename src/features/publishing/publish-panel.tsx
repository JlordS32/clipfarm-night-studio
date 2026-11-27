import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { CommandError, FieldError, QueryError, ReadNotice } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import {
  cancelPublication, confirmPublication, publicationsQuery, publishDraftQuery, publishingQuery, queuePublications, retryPublication,
  type Publication, type PublishDraft, type Visibility,
} from './api'
import { liveChannels, publicationStatus, shortUrl, tagList, visibilityOptions } from './presentation'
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
    {shown.length > 0 && <ol className="grid gap-2">
      {shown.map((publication) => <PublicationRow key={publication.id} publication={publication} />)}
    </ol>}
    {approved && channels.data && !live.length && <p className="text-sm text-muted-foreground">
      <Link className="text-ink hover:underline" to="/settings/publishing">Connect a YouTube channel</Link> to publish this clip.
    </p>}
    {approved && unusedChannel && <Button type="button" size="sm" variant={shown.length ? 'outline' : 'default'} className="justify-self-start"
      onClick={() => setOpen(true)}>{shown.length ? 'Publish to another channel' : 'Publish to YouTube'}</Button>}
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
    {draft.data && channels.data && <PublishForm draft={draft.data} channelNames={new Map(liveChannels(channels.data).map((item) => [item.id, item.title]))} done={done} />}
  </>
}

function PublishForm({ draft, channelNames, done }: { draft: PublishDraft; channelNames: Map<number, string>; done: () => void }) {
  const firstChannel = draft.suggested_channel_id ?? draft.drafts.find((item) => !draft.channel_ids_used.includes(item.channel_id))?.channel_id ?? draft.drafts[0]?.channel_id
  const [channelId, setChannelId] = useState(firstChannel)
  const proposed = draft.drafts.find((item) => item.channel_id === channelId)?.metadata
  const [visibility, setVisibility] = useState<Visibility | undefined>(undefined)
  const [alsoHere, setAlsoHere] = useState(false)
  const [validation, setValidation] = useState('')
  const [requestKey] = useState(() => crypto.randomUUID())
  const cache = useQueryClient()
  const notify = useToast()
  const alreadyThere = channelId !== undefined && draft.channel_ids_used.includes(channelId)
  const elsewhere = draft.channel_ids_used.some((id) => id !== channelId)
  const publish = useMutation({
    mutationFn: (request: Parameters<typeof queuePublications>) => queuePublications(...request),
    onSuccess: () => { notify({ text: `Queued for ${channelNames.get(channelId ?? 0) ?? 'YouTube'}` }); done() },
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
    setValidation('')
    publish.mutate([[{
      run_id: draft.run_id,
      revision_id: draft.revision_id,
      channel_id: channelId,
      metadata: {
        title,
        description: String(fields.get('description') ?? '').trim(),
        tags: tagList(String(fields.get('tags') ?? '')),
        visibility: visibility ?? proposed?.visibility ?? 'private',
      },
    }], `${requestKey}-${channelId}`, elsewhere])
  }

  if (!proposed) return <p className="text-sm text-muted-foreground">Connect a YouTube channel first.</p>
  return <form className="grid gap-4" onSubmit={submit} aria-label="Publish to YouTube" key={channelId}>
    <label className="grid gap-1 text-sm">Channel
      <Select value={String(channelId)} className="mt-0" onChange={(value) => { setChannelId(Number(value)); setVisibility(undefined); setAlsoHere(false) }}
        options={draft.drafts.map((item) => ({
          value: String(item.channel_id),
          label: `${channelNames.get(item.channel_id) ?? 'Channel'}${item.channel_id === draft.suggested_channel_id ? ' (this streamer’s channel)' : ''}`,
        }))} />
    </label>
    {alreadyThere && <p className="text-sm text-muted-foreground">This clip is already on this channel or on its way there.</p>}
    <label className="grid gap-1 text-sm">Title<Input name="title" maxLength={titleMaximum} required defaultValue={proposed.title} /></label>
    <label className="grid gap-1 text-sm">Description<Textarea name="description" maxLength={descriptionMaximum} defaultValue={proposed.description} rows={4} /></label>
    <div className="grid gap-1 text-sm">
      <span>Credit, added at the end</span>
      <p className="text-muted-foreground wrap-anywhere">{draft.attribution}</p>
    </div>
    <label className="grid gap-1 text-sm">Tags<Input name="tags" defaultValue={proposed.tags.join(', ')} placeholder="gta rp, gaming" /></label>
    <label className="grid gap-1 text-sm">Visibility
      <Select value={visibility ?? proposed.visibility} onChange={(value) => setVisibility(value as Visibility)} options={visibilityOptions} className="mt-0" />
    </label>
    {elsewhere && !alreadyThere && <label className="flex items-start gap-2 text-sm">
      <Checkbox checked={alsoHere} onCheckedChange={(checked) => setAlsoHere(checked === true)} className="mt-0.5" />
      <span>Also post it here. YouTube may treat the same clip on several channels as reused content.</span>
    </label>}
    <FieldError message={validation} />
    <CommandError error={publish.error} />
    <Button type="submit" className="justify-self-start" disabled={publish.isPending || alreadyThere}>{publish.isPending ? 'Queueing…' : 'Publish'}</Button>
  </form>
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
  const tone = publication.state === 'published' ? 'live' : publication.state === 'failed' || publication.state === 'unconfirmed' ? 'alert' : 'wait'
  return <li className="grid gap-2 rounded-md border border-line px-3 py-2 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span className="flex items-center gap-2 font-medium"><i className="status-dot" data-tone={tone} aria-hidden="true" />{publication.channel_title ?? 'YouTube'}</span>
      <span className="text-xs text-muted-foreground">{dateLabel(publication.published_at ?? publication.created_at)}</span>
    </div>
    <p role="status" className="text-muted-foreground">{publicationStatus(publication)}</p>
    {publication.state === 'published' && publication.video_id && <a className="inline-flex items-center gap-1 justify-self-start hover:underline"
      href={shortUrl(publication.video_id)} target="_blank" rel="noreferrer">Open on YouTube <ArrowUpRight className="size-3.5" aria-hidden="true" /></a>}
    {publication.state === 'unconfirmed' && <div className="grid gap-2">
      <Input aria-label="Link to the Short, if it is on your channel" placeholder="Link to the Short, if it’s there" value={videoUrl}
        onChange={(event) => setVideoUrl(event.target.value)} className="h-8" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" type="button" disabled={action.isPending}
          onClick={() => action.mutate(() => confirmPublication(publication.id, true, videoUrl.trim()))}>It’s on my channel</Button>
        <Button size="sm" variant="outline" type="button" disabled={action.isPending}
          onClick={() => action.mutate(() => confirmPublication(publication.id, false))}>It isn’t, upload again</Button>
      </div>
    </div>}
    {(publication.state === 'failed' || publication.state === 'queued') && <div className="flex flex-wrap gap-2">
      {publication.state === 'failed' && <Button size="sm" variant="outline" type="button" disabled={action.isPending}
        onClick={() => action.mutate(() => retryPublication(publication.id))}>Try again</Button>}
      <Button size="sm" variant="ghost" type="button" disabled={action.isPending}
        onClick={() => action.mutate(() => cancelPublication(publication.id))}>Cancel upload</Button>
    </div>}
    <CommandError error={action.error} />
  </li>
}
