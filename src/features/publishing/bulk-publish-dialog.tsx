import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ApiError } from '../../shared/api'
import { CommandError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { publishDraftQuery, publishingQuery, queuePublications, type PublicationItem, type Visibility } from './api'
import { liveChannels, privateUploadsNote, providerLabels, visibilityOptions } from './presentation'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const routedChoice = 'routed'
const channelDefault = 'default'
const conflict = 409
type Outcome = { queued: number; skipped: number; refused: string[] }

// Publishes the selected gallery clips: each to its streamer's channel, or all to one channel.
export function BulkPublishDialog({ runIds, open, setOpen, onPublished }: {
  runIds: string[]; open: boolean; setOpen: (open: boolean) => void; onPublished: () => void
}) {
  const channels = useQuery({ ...publishingQuery, enabled: open })
  const live = liveChannels(channels.data)
  const [target, setTarget] = useState(routedChoice)
  const [visibility, setVisibility] = useState<string>(channelDefault)
  const [requestKey] = useState(() => crypto.randomUUID())
  const [progress, setProgress] = useState(0)
  const cache = useQueryClient()
  const notify = useToast()
  const count = runIds.length
  const clips = (amount: number) => `${amount} ${amount === 1 ? 'clip' : 'clips'}`
  const fallback = live[0]?.id

  const publish = useMutation({
    mutationFn: async (): Promise<Outcome> => {
      setProgress(0)
      const items: PublicationItem[] = []
      let skipped = 0
      // Drafts are read one by one, so a big selection does not flood the backend.
      for (const runId of runIds) {
        try {
          const draft = await cache.fetchQuery({ ...publishDraftQuery(runId), staleTime: 0 })
          const channelId = target === routedChoice ? draft.suggested_channel_id ?? fallback : Number(target)
          const channelDraft = draft.drafts.find((item) => item.channel_id === channelId)
          const proposed = channelDraft?.metadata
          // A visibility the channel's platform doesn't offer keeps the channel's own (Meta's Reels are public only).
          const offered = channelDraft?.visibility_options ?? ['private', 'unlisted', 'public']
          const chosen = visibility !== channelDefault && offered.includes(visibility as Visibility) ? visibility as Visibility : undefined
          if (channelId === undefined || !proposed || draft.channel_ids_used.includes(channelId)) skipped += 1
          else items.push({
            run_id: runId, revision_id: draft.revision_id, channel_id: channelId,
            metadata: { ...proposed, visibility: chosen ?? proposed.visibility },
          })
        } catch (error) {
          // A clip that isn't approved has no draft; it is skipped and counted.
          if (error instanceof ApiError && error.status === conflict) skipped += 1
          else throw error
        }
        setProgress((done) => done + 1)
      }
      if (!items.length) return { queued: 0, skipped, refused: [] }
      const result = await queuePublications(items, requestKey)
      return { queued: result.queued.length, skipped, refused: result.refused.map((item) => item.reason) }
    },
    onSuccess: ({ queued, skipped, refused }) => {
      const notes = [skipped && `${clips(skipped)} skipped: not approved or already on that channel.`, refused[0]].filter(Boolean).join(' ')
      if (queued) notify({ text: `Queued ${clips(queued)} to publish.${notes ? ` ${notes}` : ''}`, tone: notes ? 'info' : 'success' })
      else notify({ text: `Nothing was queued. ${notes || 'Approve clips before publishing them.'}`, tone: 'info' })
      setOpen(false)
      if (queued) onPublished()
    },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })

  return <Dialog open={open} onOpenChange={(next) => { if (!publish.isPending) setOpen(next) }}>
    <DialogContent className="border-line-hover bg-popover sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="font-medium">Publish {clips(count)}</DialogTitle>
        <DialogDescription>Approved clips are uploaded with each channel’s default details. Clips that aren’t approved are skipped.</DialogDescription>
      </DialogHeader>
      {channels.data && !live.length && <p className="text-sm">
        <Link className="text-ink hover:underline" to="/settings/publishing">Connect a channel</Link> first.
      </p>}
      {live.length > 0 && <div className="grid gap-4">
        <label className="grid gap-1 text-sm">Send to
          <Select value={target} onChange={setTarget} className="mt-0" options={[
            { value: routedChoice, label: 'Each streamer’s channel', hint: `Clips without one go to ${live[0].title}.` },
            ...live.map((channel) => ({ value: String(channel.id), label: `${channel.title} · ${providerLabels[channel.provider]}` })),
          ]} />
        </label>
        <label className="grid gap-1 text-sm">Visibility
          <Select value={visibility} onChange={setVisibility} className="mt-0"
            options={[{ value: channelDefault, label: 'Each channel’s default' }, ...visibilityOptions]} />
        </label>
        {live.some((channel) => channel.provider === 'youtube') && <p className="text-sm text-muted-foreground">{privateUploadsNote}</p>}
      </div>}
      {publish.isPending && <p role="status" className="text-sm text-muted-foreground">Preparing {Math.min(progress + 1, count)} of {count}…</p>}
      <CommandError error={publish.error} />
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" type="button" disabled={publish.isPending}>Not now</Button></DialogClose>
        <Button type="button" disabled={!live.length || publish.isPending} onClick={() => publish.mutate()}>
          {publish.isPending ? 'Queueing…' : `Publish ${clips(count)}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
