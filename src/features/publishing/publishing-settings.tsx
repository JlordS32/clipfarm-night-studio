import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CommandError, QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { SkeletonRows } from '../../shared/skeleton'
import { useToast } from '../../shared/use-toast'
import { disconnectChannel, publishingQuery, type Channel, type ClientMode, type PublishingOverview } from './api'
import { ChannelDialog } from './channel-dialog'
import { isPaused, liveChannels, privateUploadsNote, rightsNote, signInEndingSoon, signInNote } from './presentation'
import { useConnectYouTube } from './use-connect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const modeOptions: { value: ClientMode; label: string; hint: string }[] = [
  { value: 'clipfarm', label: 'ClipFarm', hint: 'Sign in through ClipFarm’s Google project. Its daily upload limit is shared.' },
  { value: 'own', label: 'Your Google project', hint: 'Sign in through the Google project saved below, on its own upload limit.' },
]

// Connected YouTube channels with their limits, defaults and a way to connect another one.
export function PublishingSettings() {
  const query = useQuery(publishingQuery)
  return <>
    <QueryError query={query} what="publishing channels" />
    {query.isPending && <SkeletonRows count={2} className="settings-rows" />}
    {query.data && <Channels overview={query.data} />}
  </>
}

function Channels({ overview }: { overview: PublishingOverview }) {
  const available = modeOptions.filter((option) => overview.clients[option.value])
  const [mode, setMode] = useState<ClientMode | undefined>(undefined)
  const chosen = available.find((option) => option.value === mode) ?? available[0]
  const [confirming, setConfirming] = useState(false)
  const connect = useConnectYouTube()
  const channels = liveChannels(overview)
  const anyPrivate = channels.length > 0

  return <>
    {channels.map((channel) => <ChannelRow key={channel.id} channel={channel} overview={overview} />)}
    {!channels.length && <div className="settings-row">
      <div><span className="settings-label">No channels yet</span><p>Connect a YouTube channel to publish approved clips from the clip page or the gallery.</p></div>
    </div>}
    <div className="settings-row">
      <div>
        <span className="settings-label">Connect a channel</span>
        <p>{available.length ? chosen?.hint
          : 'YouTube sign-in isn’t set up yet. Save your Google project’s OAuth client under Your Google project below.'}</p>
      </div>
      <div className="settings-control wide">
        {available.length > 1 && <Select aria-label="Sign in through" value={chosen?.value} className="mt-0"
          options={available.map(({ value, label }) => ({ value, label }))} onChange={(value) => setMode(value as ClientMode)} />}
        <Button type="button" disabled={!chosen || connect.isPending} onClick={() => setConfirming(true)}>
          {connect.isPending ? 'Opening Google…' : channels.length ? 'Connect another channel' : 'Connect YouTube'}
        </Button>
      </div>
    </div>
    {anyPrivate && <p className="px-5 py-3 text-sm text-muted-foreground">{privateUploadsNote}</p>}
    <Dialog open={confirming} onOpenChange={(open) => { if (!connect.isPending) setConfirming(open) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Connect a YouTube channel</DialogTitle>
          <DialogDescription>Google asks you to choose the channel and allow uploads. ClipFarm never sees your password.</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{rightsNote}</p>
        <p className="text-sm text-muted-foreground">{privateUploadsNote}</p>
        <CommandError error={connect.error} />
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={connect.isPending}>Not now</Button></DialogClose>
          <Button type="button" disabled={!chosen || connect.isPending} onClick={() => chosen && connect.mutate(chosen.value)}>
            {connect.isPending ? 'Opening Google…' : 'Continue to Google'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

function ChannelRow({ channel, overview }: { channel: Channel; overview: PublishingOverview }) {
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const connect = useConnectYouTube()
  const removal = useMutation({
    mutationFn: () => disconnectChannel(channel.id),
    onSuccess: () => { setRemoving(false); notify({ text: `Disconnected ${channel.title}` }) },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })
  const used = channel.project_uploads_today ?? 0
  const status = channel.state === 'reconnect_required' ? 'Sign in again to keep uploading.'
    : isPaused(channel) ? `YouTube’s daily upload limit is reached. Uploads resume ${dateLabel(channel.paused_until)}.`
      : `${used} of ${overview.daily_cap} uploads today${channel.client_mode === 'own' ? ' on your Google project' : ''}.`
  const streamers = channel.profile_ids?.length ?? 0

  return <div className="settings-row">
    <div className="flex min-w-0 items-start gap-3">
      {channel.avatar_url
        ? <img src={channel.avatar_url} alt="" className="size-9 shrink-0 rounded-full" referrerPolicy="no-referrer" />
        : <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium">{channel.title.slice(0, 1)}</span>}
      <div className="min-w-0">
        <span className="settings-label flex items-center gap-2">
          <i className="status-dot" data-tone={channel.state === 'connected' && !isPaused(channel) ? 'live' : 'wait'} aria-hidden="true" />
          {channel.title}
        </span>
        <p>{status}{streamers ? ` Proposed for ${streamers} ${streamers === 1 ? 'streamer' : 'streamers'}.` : ''}{channel.auto_publish_since ? ' Publishes approved clips automatically.' : ''}</p>
        {channel.state === 'connected' && signInNote(channel) && <p className={signInEndingSoon(channel) ? 'text-status-wait' : undefined}>{signInNote(channel)}</p>}
        <CommandError error={removal.error ?? connect.error} />
      </div>
    </div>
    <div className="settings-control">
      {(channel.state === 'reconnect_required' || signInEndingSoon(channel)) && <Button size="sm" type="button" disabled={connect.isPending}
        onClick={() => connect.mutate(channel.client_mode)}>Sign in again</Button>}
      <Button size="sm" variant="outline" type="button" onClick={() => setEditing(true)}>Defaults</Button>
      <Button size="sm" variant="ghost" type="button" className="text-destructive hover:text-destructive" onClick={() => setRemoving(true)}>Disconnect</Button>
    </div>
    <ChannelDialog channel={channel} open={editing} setOpen={setEditing} />
    <Dialog open={removing} onOpenChange={(open) => { if (!removal.isPending) setRemoving(open) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Disconnect {channel.title}?</DialogTitle>
          <DialogDescription>ClipFarm forgets this sign-in and cancels uploads that haven’t started. Videos already on YouTube stay up.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={removal.isPending}>Keep it</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85" disabled={removal.isPending}
            onClick={() => removal.mutate()}>{removal.isPending ? 'Disconnecting…' : 'Disconnect'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
