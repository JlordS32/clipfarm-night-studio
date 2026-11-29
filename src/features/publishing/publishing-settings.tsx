import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CommandError, QueryError } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { dateLabel } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { SkeletonRows } from '../../shared/skeleton'
import { useToast } from '../../shared/use-toast'
import { disconnectChannel, publishingQuery, signInFor, type Channel, type ClientMode, type PublishingOverview, type SignInProvider } from './api'
import { ChannelDialog } from './channel-dialog'
import { isPaused, liveChannels, privateUploadsNote, providerLabels, rightsNote, signInEndingSoon, signInNote } from './presentation'
import { reconnectRequest, useConnect } from './use-connect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const modeOptions: { value: ClientMode; label: string; hint: string }[] = [
  { value: 'clipfarm', label: 'ClipFarm', hint: 'Sign in through ClipFarm’s Google project. Its daily upload limit is shared.' },
  { value: 'own', label: 'Your Google project', hint: 'Sign in through the Google project saved below, on its own upload limit.' },
]
// What each sign-in connects and what the owner sees on the platform's page.
const platformCopy: Record<SignInProvider, { empty: string; connect: string; dialog: string; continueLabel: string; keysMissing: string; privacy: string }> = {
  youtube: {
    empty: 'Connect a YouTube channel to publish approved clips from the clip page or the gallery.',
    connect: 'Connect YouTube',
    dialog: 'Google asks you to choose the channel and allow uploads. ClipFarm never sees your password.',
    continueLabel: 'Continue to Google',
    keysMissing: 'YouTube sign-in isn’t set up yet. Save your Google project’s OAuth client under Your Google project below.',
    privacy: privateUploadsNote,
  },
  tiktok: {
    empty: 'Connect a TikTok account to post approved clips to it.',
    connect: 'Connect TikTok',
    dialog: 'TikTok asks you to allow ClipFarm to post videos to your account. ClipFarm never sees your password.',
    continueLabel: 'Continue to TikTok',
    keysMissing: 'Save your TikTok app’s client key and secret below first.',
    privacy: 'Until TikTok audits your app, posts can only be Only me, and your account must be private.',
  },
  meta: {
    empty: 'Connect your Facebook Pages and the Instagram professional accounts linked to them.',
    connect: 'Connect Instagram and Facebook',
    dialog: 'Facebook asks which Pages to share with ClipFarm. Each Page and the Instagram account linked to it become channels. ClipFarm never sees your password.',
    continueLabel: 'Continue to Facebook',
    keysMissing: 'Save your Meta app’s ID and secret below first.',
    privacy: 'Facebook and Instagram Reels are always public.',
  },
}

// Connected channels of one sign-in with their limits and defaults, and a way to connect another.
export function PublishingSettings({ provider = 'youtube' }: { provider?: SignInProvider }) {
  const query = useQuery(publishingQuery)
  return <>
    <QueryError query={query} what="publishing channels" />
    {query.isPending && <SkeletonRows count={2} className="settings-rows" />}
    {query.data && <Channels overview={query.data} provider={provider} />}
  </>
}

function Channels({ overview, provider }: { overview: PublishingOverview; provider: SignInProvider }) {
  const youtube = provider === 'youtube'
  const available = youtube ? modeOptions.filter((option) => overview.clients[option.value])
    : overview.platforms[provider] ? [modeOptions[1]] : []
  const [mode, setMode] = useState<ClientMode | undefined>(undefined)
  const chosen = available.find((option) => option.value === mode) ?? available[0]
  const [confirming, setConfirming] = useState(false)
  const connect = useConnect()
  const copy = platformCopy[provider]
  const channels = liveChannels(overview).filter((channel) => signInFor[channel.provider] === provider)

  return <>
    {channels.map((channel) => <ChannelRow key={channel.id} channel={channel} overview={overview} />)}
    {!channels.length && <div className="settings-row">
      <div><span className="settings-label">No channels yet</span><p>{copy.empty}</p></div>
    </div>}
    <div className="settings-row">
      <div>
        <span className="settings-label">{youtube ? 'Connect a channel' : 'Connect'}</span>
        <p>{available.length ? youtube ? chosen?.hint : copy.privacy : copy.keysMissing}</p>
      </div>
      <div className="settings-control wide">
        {available.length > 1 && <Select aria-label="Sign in through" value={chosen?.value} className="mt-0"
          options={available.map(({ value, label }) => ({ value, label }))} onChange={(value) => setMode(value as ClientMode)} />}
        <Button type="button" disabled={!chosen || connect.isPending} onClick={() => setConfirming(true)}>
          {connect.isPending ? 'Opening sign-in…' : channels.length ? youtube ? 'Connect another channel' : 'Connect again' : copy.connect}
        </Button>
      </div>
    </div>
    {youtube && channels.length > 0 && <p className="px-5 py-3 text-sm text-muted-foreground">{privateUploadsNote}</p>}
    <Dialog open={confirming} onOpenChange={(open) => { if (!connect.isPending) setConfirming(open) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">{youtube ? 'Connect a YouTube channel' : copy.connect}</DialogTitle>
          <DialogDescription>{copy.dialog}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{rightsNote}</p>
        <p className="text-sm text-muted-foreground">{copy.privacy}</p>
        <CommandError error={connect.error} />
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={connect.isPending}>Not now</Button></DialogClose>
          <Button type="button" disabled={!chosen || connect.isPending} onClick={() => chosen && connect.mutate({ provider, mode: chosen.value })}>
            {connect.isPending ? 'Opening sign-in…' : copy.continueLabel}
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
  const connect = useConnect()
  const removal = useMutation({
    mutationFn: () => disconnectChannel(channel.id),
    onSuccess: () => { setRemoving(false); notify({ text: `Disconnected ${channel.title}` }) },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })
  const label = providerLabels[channel.provider]
  const youtube = channel.provider === 'youtube'
  const cap = overview.daily_caps?.[channel.provider] ?? overview.daily_cap
  const used = (youtube ? channel.project_uploads_today : channel.uploads_today) ?? 0
  const status = channel.state === 'reconnect_required' ? 'Sign in again to keep uploading.'
    : isPaused(channel) ? `${label}’s daily ${youtube ? 'upload' : 'posting'} limit is reached. ${youtube ? 'Uploads' : 'Posts'} resume ${dateLabel(channel.paused_until)}.`
      : youtube ? `${used} of ${cap} uploads today${channel.client_mode === 'own' ? ' on your Google project' : ''}.` : `${used} of ${cap} posts today.`
  const streamers = channel.profile_ids?.length ?? 0

  return <div className="settings-row">
    <div className="flex min-w-0 items-start gap-3">
      <span className="relative shrink-0">
        {channel.avatar_url
          ? <img src={channel.avatar_url} alt="" className="size-9 rounded-full" referrerPolicy="no-referrer" />
          : <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-muted text-sm font-medium">{channel.title.replace(/^@/, '').slice(0, 1)}</span>}
        <span className="absolute -right-1 -bottom-1 rounded-full bg-popover p-px"><PlatformMark platform={channel.provider} size={14} /></span>
      </span>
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
        onClick={() => connect.mutate(reconnectRequest(channel))}>Sign in again</Button>}
      <Button size="sm" variant="outline" type="button" onClick={() => setEditing(true)}>Defaults</Button>
      <Button size="sm" variant="ghost" type="button" className="text-destructive hover:text-destructive" onClick={() => setRemoving(true)}>Disconnect</Button>
    </div>
    <ChannelDialog channel={channel} open={editing} setOpen={setEditing} />
    <Dialog open={removing} onOpenChange={(open) => { if (!removal.isPending) setRemoving(open) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Disconnect {channel.title}?</DialogTitle>
          <DialogDescription>ClipFarm forgets this sign-in and cancels uploads that haven’t started. Videos already on {label} stay up.</DialogDescription>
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
