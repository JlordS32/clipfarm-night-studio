import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CommandError } from '../../shared/feedback'
import { externalUrl } from '../../shared/presentation'
import { PlatformMark } from '../../shared/platform-mark'
import { platformNames } from '../../shared/platform'
import { useToast } from '../../shared/use-toast'
import { linkStreamerChannel, unlinkStreamerChannel, type LinkedChannel } from './api'

const maximumChannelLinkLength = 2000

function channelLabel(channel: LinkedChannel) {
  return channel.name ?? channel.handle ?? channel.channel_id
}

export function LinkedChannels({ channels, profileId }: { channels: LinkedChannel[]; profileId: string }) {
  const cache = useQueryClient()
  const notify = useToast()
  const [editing, setEditing] = useState<LinkedChannel>()
  const [removing, setRemoving] = useState<string>()
  const invalidate = () => cache.invalidateQueries({ queryKey: ['streamers'] })
  const link = useMutation({
    mutationFn: ({ url, replaceId }: { url: string; replaceId?: string }) =>
      linkStreamerChannel(profileId, url, replaceId),
    onSuccess: async (_profile, { replaceId }) => {
      await invalidate()
      setEditing(undefined)
      notify({ text: replaceId ? 'Channel updated' : 'Channel linked' })
    },
  })
  const unlink = useMutation({
    mutationFn: (id: string) => unlinkStreamerChannel(profileId, id),
    onSuccess: async (_profile, id) => {
      await invalidate()
      if (editing?.id === id) setEditing(undefined)
      setRemoving(undefined)
      notify({ text: 'Channel removed' })
    },
  })
  const busy = link.isPending || unlink.isPending
  const channel = removing ? channels.find((item) => item.id === removing) : undefined
  return <section className="panel grid min-w-0 content-start gap-3" aria-labelledby="streamer-channels">
    <div>
      <h2 id="streamer-channels" className="font-medium">Linked channels</h2>
      <p className="mt-1 text-sm text-muted-foreground">Paste a channel or video link to look up its creator.</p>
    </div>
    {channels.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line bg-ground">
      {channels.map((item) => {
        const name = channelLabel(item)
        const url = externalUrl(item.url)
        return <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <PlatformMark platform={item.provider} size={22} />
            <div className="min-w-0">
            {url ? <a className="inline-flex items-baseline gap-1.5 text-sm font-medium hover:underline" href={url}
              target="_blank" rel="noreferrer">
              <span className="wrap-anywhere">{name}</span><ArrowUpRight className="size-3 shrink-0 self-center text-muted-foreground" aria-hidden="true" />
            </a> : <span className="text-sm font-medium wrap-anywhere">{name}</span>}
            <p className="text-xs text-muted-foreground wrap-anywhere">
              {platformNames[item.provider]}
              {item.handle && item.handle !== name && ` · ${item.handle}`}
            </p>
            </div>
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Edit ${name}`} onClick={() => {
              link.reset()
              setRemoving(undefined)
              setEditing(item)
            }}>Edit</Button>
            <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={`Remove ${name}`} onClick={() => {
              unlink.reset()
              setRemoving(item.id)
            }}>Remove</Button>
          </div>
        </li>
      })}
    </ul>}
    {channel && <div className="grid gap-2 rounded-lg border border-line p-3 text-sm">
      <p>Remove {channelLabel(channel)} from this profile? Existing recordings and clips keep their assignments.</p>
      <div className="flex gap-2">
        <Button size="sm" type="button" variant="destructive" disabled={busy} onClick={() => unlink.mutate(channel.id)}>
          {unlink.isPending ? 'Removing…' : 'Remove channel'}
        </Button>
        <Button size="sm" type="button" variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>Cancel</Button>
      </div>
      <CommandError error={unlink.error} />
    </div>}
    <form key={editing?.id ?? 'add'} className="grid gap-2" aria-label={editing ? 'Edit channel' : 'Add channel'}
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const url = String(new FormData(form).get('url') ?? '').trim()
        if (url) link.mutate({ url, replaceId: editing?.id }, { onSuccess: () => form.reset() })
      }}>
      <label className="text-sm text-muted-foreground" htmlFor="streamer-channel-url">
        {editing ? `Replace ${channelLabel(editing)}` : 'Channel or video link'}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input id="streamer-channel-url" className="min-w-0 flex-1" name="url" type="url" required
          maxLength={maximumChannelLinkLength} defaultValue={editing?.url} placeholder="https://www.youtube.com/@channel" />
        <Button type="submit" variant={editing ? 'default' : 'outline'} disabled={busy}>
          {link.isPending ? 'Finding channel…' : editing ? 'Save channel' : 'Add channel'}
        </Button>
        {editing && <Button type="button" variant="ghost" disabled={busy} onClick={() => {
          link.reset()
          setEditing(undefined)
        }}>Cancel edit</Button>}
      </div>
      <CommandError error={link.error} />
    </form>
  </section>
}
