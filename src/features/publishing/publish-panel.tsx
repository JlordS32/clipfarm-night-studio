import { useEffect, useState, type FormEvent } from 'react'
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
  activePublicationStates, type Channel, type Provider, type Publication, type PublishDraft, type Visibility,
} from './api'
import { ChannelPicker } from './channel-picker'
import { TagEditor } from './tag-editor'
import { isScheduled, liveChannels, localInputValue, postUrl, providerLabels, publicationStatus, suggestedPublishTime, visibilityChoices } from './presentation'
import { ScheduleField } from './schedule-field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const titleMaximum = 100
// The credit line and its separating blank line take room from YouTube's 5000-character description.
const descriptionMaximum = 4500
// TikTok, Instagram and Facebook take the caption, credit line included, up to this length.
const captionMaximum = 2200

// Publishing on the clip page: what was sent where, and a form for the approved revision.
export function PublishPanel({ runId, approved }: { runId: string; approved: boolean }) {
  const [open, setOpen] = useState(false)
  const [dialogTitle, setDialogTitle] = useState('Publish')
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
      <Link className="text-ink hover:underline" to="/settings/publishing">Connect a channel</Link> to publish this clip.
    </p>}
    {approved && unusedChannel && (shown.length
      ? <Button type="button" size="sm" variant="ghost" className="justify-self-start px-2 text-muted-foreground hover:text-ink"
        onClick={() => setOpen(true)}><Plus aria-hidden="true" />Publish to another channel</Button>
      : <Button type="button" size="sm" className="justify-self-start" onClick={() => setOpen(true)}>
        {platformsOf(live).map((platform) => <PlatformMark key={platform} platform={platform} size={16} />)}
        {platformsOf(live).length === 1 ? `Publish to ${providerLabels[platformsOf(live)[0]]}` : 'Publish'}</Button>)}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="publish-dialog max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-medium">{dialogTitle}</DialogTitle>
          <DialogDescription>Uploads the approved version exactly as it is. Later edits don’t change it.</DialogDescription>
        </DialogHeader>
        {open && <DraftLoader runId={runId} done={() => setOpen(false)} onPlatform={(provider) => setDialogTitle(`Publish to ${providerLabels[provider]}`)} />}
      </DialogContent>
    </Dialog>
  </div>
}

// The platforms of the connected channels, each once, in a stable order.
function platformsOf(channels: Channel[]) {
  return [...new Set(channels.map((channel) => channel.provider))]
}

function DraftLoader({ runId, done, onPlatform }: { runId: string; done: () => void; onPlatform: (provider: Provider) => void }) {
  const draft = useQuery({ ...publishDraftQuery(runId), staleTime: 0 })
  const channels = useQuery(publishingQuery)
  return <>
    {draft.isPending && <p role="status" className="text-sm text-muted-foreground">Preparing the upload…</p>}
    <QueryError query={draft} what="the upload details" />
    {draft.data && channels.data && <PublishForm draft={draft.data} channels={liveChannels(channels.data)} done={done} onPlatform={onPlatform} />}
  </>
}

function PublishForm({ draft, channels, done, onPlatform }: {
  draft: PublishDraft; channels: Channel[]; done: () => void; onPlatform: (provider: Provider) => void
}) {
  const firstChannel = draft.suggested_channel_id ?? draft.drafts.find((item) => !draft.channel_ids_used.includes(item.channel_id))?.channel_id ?? draft.drafts[0]?.channel_id
  const [channelId, setChannelId] = useState(firstChannel)
  const channelDraft = draft.drafts.find((item) => item.channel_id === channelId)
  const proposed = channelDraft?.metadata
  const provider: Provider = channels.find((channel) => channel.id === channelId)?.provider ?? channelDraft?.provider ?? 'youtube'
  const label = providerLabels[provider]
  const youtube = provider === 'youtube'
  // TikTok and Instagram show no title; Facebook keeps it next to the caption.
  const titled = youtube || provider === 'facebook'
  const choices = visibilityChoices(provider, channelDraft?.visibility_options)
  useEffect(() => onPlatform(provider), [onPlatform, provider])
  const [visibility, setVisibility] = useState<Visibility | undefined>(undefined)
  const [tags, setTags] = useState<string[]>(proposed?.tags ?? [])
  const [alsoHere, setAlsoHere] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [earliest] = useState(() => localInputValue(new Date()))
  const [publishAt, setPublishAt] = useState(() => suggestedPublishTime())
  const [validation, setValidation] = useState('')
  const [requestKey] = useState(() => crypto.randomUUID())
  const cache = useQueryClient()
  const notify = useToast()
  const alreadyThere = channelId !== undefined && draft.channel_ids_used.includes(channelId)
  // A second channel on the same platform is what reused-content rules are about; other platforms are ordinary.
  const sameProvider = (id: number) => channels.find((channel) => channel.id === id)?.provider === provider
  const elsewhere = draft.channel_ids_used.some((id) => id !== channelId && sameProvider(id))
  const publish = useMutation({
    mutationFn: (request: Parameters<typeof queuePublications>) => queuePublications(...request),
    onSuccess: () => {
      const channel = channels.find((item) => item.id === channelId)?.title ?? label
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
    const title = String(fields.get('title') ?? proposed?.title ?? '').trim()
    if (!title) return setValidation('Add a title.')
    if (/[<>]/.test(title + String(fields.get('description') ?? ''))) return setValidation(youtube ? 'YouTube doesn’t allow < or > in the title or description.' : 'Remove < and > from the caption.')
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
        tags: youtube ? tags : [],
        visibility: visibility ?? proposed?.visibility ?? choices[0].value,
      },
      ...(scheduledAt ? { publish_at: scheduledAt.toISOString() } : {}),
    }], `${requestKey}-${channelId}`, elsewhere])
  }

  if (!proposed) return <p className="text-sm text-muted-foreground">Connect a channel first.</p>
  return <form className="grid gap-4" onSubmit={submit} aria-label={`Publish to ${label}`} key={channelId}>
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
    {titled && <label className="grid gap-1 text-sm">Title<Input name="title" maxLength={titleMaximum} required defaultValue={proposed.title} /></label>}
    <label className="grid gap-1 text-sm">{youtube ? 'Description' : 'Caption'}<Textarea name="description" maxLength={youtube ? descriptionMaximum : captionMaximum} defaultValue={proposed.description} rows={6} />
      <span className="text-xs text-muted-foreground">Written from the AI editor’s notes. The last line credits the streamer and links the stream; keep it when you edit.</span>
    </label>
    {youtube && <TagEditor tags={tags} suggested={proposed.tags} onChange={setTags} />}
    {elsewhere && !alreadyThere && <label className="flex items-start gap-2 text-sm">
      <Checkbox checked={alsoHere} onCheckedChange={(checked) => setAlsoHere(checked === true)} className="mt-0.5" />
      <span>Also post it here. {label} may treat the same clip on several channels as reused content.</span>
    </label>}
    {/* Who sees it and when, kept together as the release decision. */}
    <section className="publish-release" aria-label="Release">
      {choices.length > 1 ? <label className="grid gap-2 text-sm">Visibility
        <Select value={visibility ?? proposed.visibility} onChange={(value) => setVisibility(value as Visibility)} options={choices} className="mt-0" />
      </label> : <p className="text-sm text-muted-foreground">{label} posts are always public.</p>}
      {provider === 'tiktok' && <p className="text-xs text-muted-foreground">Until TikTok audits your app, only Only me works, and your account must be private.</p>}
      <ScheduleField scheduling={scheduling} onSchedulingChange={setScheduling} publishAt={publishAt}
        onPublishAtChange={setPublishAt} earliestDate={earliest.slice(0, 10)} />
    </section>
    <FieldError message={validation} />
    <CommandError error={publish.error} />
    <div className="publish-footer">
      <span className="truncate text-sm text-muted-foreground">{channels.find((item) => item.id === channelId)?.title}</span>
      <Button type="submit" disabled={publish.isPending || alreadyThere}>
        {publish.isPending ? 'Queueing…' : scheduling ? 'Schedule' : 'Publish'}</Button>
    </div>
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

export function PublicationRow({ publication }: { publication: Publication }) {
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
  const provider = publication.channel_provider ?? 'youtube'
  const label = providerLabels[provider]
  const link = publication.state === 'published' ? postUrl(publication) : undefined
  return <li className="publish-row">
    <PlatformMark platform={provider} size={18} />
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-sm font-medium">{publication.channel_title ?? label}</span>
        {link && <a className="publish-open" href={link}
          target="_blank" rel="noreferrer" aria-label={`Open on ${label}`} title={`Open on ${label}`}><ArrowUpRight aria-hidden="true" /></a>}
      </div>
      <p role="status" className={problem ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
        {publicationStatus(publication)}<span className="text-muted-foreground"> · {dateLabel(publication.published_at ?? publication.created_at)}</span>
      </p>
      {activePublicationStates.has(publication.state) && !isScheduled(publication) && <UploadProgress publication={publication} />}
      {publication.state === 'unconfirmed' && <div className="grid gap-2 pt-1">
        <Input aria-label={provider === 'youtube' ? 'Link to the Short, if it is on your channel' : `Link to the post on ${label}, if it is there`}
          placeholder={provider === 'youtube' ? 'Link to the Short, if it’s there' : 'Link to the post, if it’s there'} value={videoUrl}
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
