import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { CommandError, QueryError } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { Select } from '../../shared/select'
import { SkeletonRows } from '../../shared/skeleton'
import { useToast } from '../../shared/use-toast'
import { disconnectChannel, publishingQuery, signInFor, type Channel, type ClientMode, type PublishingOverview, type SignInProvider } from './api'
import { ChannelDialog } from './channel-dialog'
import { SetupSteps } from './own-project-guide'
import { isPaused, liveChannels, pauseNote, providerLabels, rightsNote, signInEndingSoon, signInNote, timeLabel } from './presentation'
import { reconnectRequest, useConnect } from './use-connect'
import { UsageMeter } from './usage-meter'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const signIns: readonly SignInProvider[] = ['youtube', 'tiktok', 'meta']
const modeOptions: { value: ClientMode; label: string }[] = [
  { value: 'clipfarm', label: 'ClipFarm’s Google project' },
  { value: 'own', label: 'Your Google project' },
]
// How each platform is named on its row, what its sign-in connects, and what the owner sees on its page.
const platformCopy: Record<SignInProvider, { name: string; reach: string; connect: string; dialog: string; continueLabel: string; needs: string; rule: string }> = {
  youtube: {
    name: 'YouTube',
    reach: 'Shorts on your channels',
    connect: 'Connect YouTube',
    dialog: 'Google asks you to choose the channel and allow uploads. ClipFarm never sees your password.',
    continueLabel: 'Continue to Google',
    needs: 'Needs a Google project’s keys',
    rule: 'Uploads keep the visibility you choose.',
  },
  tiktok: {
    name: 'TikTok',
    reach: 'Videos on your account',
    connect: 'Connect TikTok',
    dialog: 'TikTok asks you to allow ClipFarm to post videos to your account. ClipFarm never sees your password.',
    continueLabel: 'Continue to TikTok',
    needs: 'Needs your TikTok app’s keys',
    rule: 'Only me until TikTok audits your app.',
  },
  meta: {
    name: 'Instagram and Facebook',
    reach: 'Reels on your Pages and their linked Instagram accounts',
    connect: 'Connect Instagram and Facebook',
    dialog: 'Facebook asks which Pages to share with ClipFarm. Each Page and the Instagram account linked to it become channels. ClipFarm never sees your password.',
    continueLabel: 'Continue to Facebook',
    needs: 'Needs your Meta app’s keys',
    rule: 'Reels are always public.',
  },
}

// Every connected channel on every platform, in one list.
export function PublishingChannels() {
  const query = useQuery(publishingQuery)
  const channels = liveChannels(query.data)
  return <>
    <QueryError query={query} what="publishing channels" />
    {query.isPending && <SkeletonRows count={2} className="settings-rows" />}
    {query.data && channels.map((channel) => <ChannelRow key={channel.id} channel={channel} overview={query.data} />)}
    {query.data && !channels.length && <div className="settings-row">
      <div><span className="settings-label">No channels yet</span><p>Connect a platform below to publish approved clips from the clip page or the gallery.</p></div>
    </div>}
  </>
}

// Each platform the same way: what it reaches, whether it is ready, a way to connect, and its keys and steps.
export function PublishingPlatforms({ keys }: { keys: (provider: SignInProvider) => ReactNode }) {
  const query = useQuery(publishingQuery)
  return <>
    <QueryError query={query} what="publishing platforms" />
    {query.isPending && <SkeletonRows count={3} className="settings-rows" />}
    {query.data && signIns.map((provider) => <PlatformRow key={provider} provider={provider} overview={query.data} keys={keys(provider)} />)}
  </>
}

function PlatformRow({ provider, overview, keys }: { provider: SignInProvider; overview: PublishingOverview; keys: ReactNode }) {
  const youtube = provider === 'youtube'
  const copy = platformCopy[provider]
  const modes = youtube ? modeOptions.filter((option) => overview.clients[option.value])
    : overview.platforms[provider] ? [modeOptions[1]] : []
  const ready = modes.length > 0
  const [mode, setMode] = useState<ClientMode | undefined>(undefined)
  const chosen = modes.find((option) => option.value === mode) ?? modes[0]
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const connect = useConnect()
  const connected = liveChannels(overview).filter((channel) => signInFor[channel.provider] === provider).length
  const status = ready ? `${connected ? `${connected} connected` : 'Ready'} · ${copy.rule}` : copy.needs
  const panelId = `platform-${provider}-setup`

  return <div className="platform-row" data-open={open || undefined} role="group" aria-label={copy.name}>
    <div className="settings-row">
      <div className="flex min-w-0 items-start gap-3">
        <span className="platform-row-mark">{provider === 'meta'
          ? <><PlatformMark platform="instagram" size={18} /><PlatformMark platform="facebook" size={18} /></>
          : <PlatformMark platform={provider} size={18} />}</span>
        <div className="min-w-0">
          <span className="settings-label">{copy.name}</span>
          <p>{copy.reach}</p>
          <p className="platform-row-status" data-ready={ready || undefined}>{status}</p>
          {youtube && <ProjectUsage overview={overview} />}
        </div>
      </div>
      <div className="settings-control">
        <Button type="button" variant={ready ? 'ghost' : 'outline'} size="sm" aria-expanded={open} aria-controls={panelId}
          onClick={() => setOpen(!open)}>
          {ready ? 'Keys' : 'Set up'}<ChevronDown className="platform-row-chevron" aria-hidden="true" />
        </Button>
        {/* The bright button marks only a platform waiting for its first connection. */}
        <Button type="button" size="sm" variant={connected ? 'outline' : 'default'} disabled={!ready || connect.isPending} onClick={() => setConfirming(true)}>
          {connected ? 'Connect another' : 'Connect'}
        </Button>
      </div>
    </div>
    {open && <div id={panelId} className="platform-setup">
      {youtube && modes.length > 1 && <label className="grid max-w-sm gap-2 text-sm">Sign in through
        <Select aria-label="Sign in through" value={chosen?.value} className="mt-0" options={modes}
          onChange={(value) => setMode(value as ClientMode)} />
        <span className="text-xs text-muted-foreground">ClipFarm’s project shares its 100 uploads a day; your own project has its own.</span>
      </label>}
      <SetupSteps provider={provider} />
      <div className="platform-setup-keys">{keys}</div>
    </div>}
    <Dialog open={confirming} onOpenChange={(next) => { if (!connect.isPending) setConfirming(next) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">{youtube ? 'Connect a YouTube channel' : copy.connect}</DialogTitle>
          <DialogDescription>{copy.dialog}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{rightsNote}</p>
        <p className="text-sm text-muted-foreground">{copy.rule}</p>
        <CommandError error={connect.error} />
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={connect.isPending}>Not now</Button></DialogClose>
          <Button type="button" disabled={!chosen || connect.isPending} onClick={() => chosen && connect.mutate({ provider, mode: chosen.value })}>
            {connect.isPending ? 'Opening sign-in…' : copy.continueLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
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
  const channelCap = overview.channel_caps?.youtube
  const recent = channel.uploads_last_24h ?? 0
  const status = channel.state === 'reconnect_required' ? 'Sign in again to keep uploading.'
    : isPaused(channel) ? pauseNote(channel)
      : youtube ? (channelCap !== undefined && recent >= channelCap ? 'At its limit; the next upload waits until one leaves the 24-hour window.' : '')
        : `${channel.uploads_today ?? 0} of ${cap} posts today.`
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
        {youtube && channelCap !== undefined && channel.state === 'connected' && <UsageMeter label="Last 24 hours" used={recent} cap={channelCap} unit="uploads" />}
        {(status || streamers > 0 || channel.auto_publish_since) && <p>{[status, streamers ? `Proposed for ${streamers} ${streamers === 1 ? 'streamer' : 'streamers'}.` : '', channel.auto_publish_since ? 'Publishes approved clips automatically.' : ''].filter(Boolean).join(' ')}</p>}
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

const projectNames: Record<ClientMode, string> = { clipfarm: 'ClipFarm’s Google project', own: 'Your Google project' }

// Uploads today against each Google project's daily quota, for the projects YouTube channels sign in through.
function ProjectUsage({ overview }: { overview: PublishingOverview }) {
  const projects = new Map<string, Channel>()
  for (const channel of liveChannels(overview)) {
    if (channel.provider === 'youtube' && !projects.has(channel.client_mode)) projects.set(channel.client_mode, channel)
  }
  const channelCap = overview.channel_caps?.youtube
  if (!projects.size) return null
  return <div className="platform-usage">
    {[...projects.values()].map((channel) => <UsageMeter key={channel.client_mode} label={`${projectNames[channel.client_mode]} today`}
      used={channel.project_uploads_today ?? 0} cap={overview.daily_cap} unit="uploads" note={`Shared by its channels. Resets ${timeLabel(overview.resets_at)}.`} />)}
    {channelCap !== undefined && <p className="usage-meter-note">Each channel: up to {channelCap} uploads in any 24 hours, under YouTube’s own limit for new or unverified channels.</p>}
  </div>
}
