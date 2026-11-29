import { useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { CommandError, QueryError } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { externalUrl } from '../../shared/presentation'
import { SkeletonRows } from '../../shared/skeleton'
import { saveSettings, settingsQuery } from '../settings'
import { AddStreamerDialog, ProfileAvatar, StreamerPicker, streamersQuery } from '../streamers'
import {
  automatedWatchesQuery, automationsQuery, blankActions, blankConditions, liveSessionsQuery,
  type AutomatedWatch, type Rule,
} from './api'
import {
  actionPhrase, channelLabel, conditionPhrases, evaluationOrder, platformNames, watchedStreamers, watchSummary,
  type ChannelStatus, type ChannelTone, type WatchedStreamer,
} from './presentation'
import { RuleDialog } from './rule-dialog'
import { useAutomationCommands } from './use-automation-commands'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import './automations.css'

type Profile = { id: string; name: string; channel_count?: number }
type Editing = { rule?: Rule; profileId?: string } | undefined
const everyoneRule = { name: 'Record every live stream', profile_id: null, enabled: true, conditions: blankConditions, actions: blankActions }
const statusTones: Record<ChannelTone, string> = {
  recording: 'live', waiting: 'wait', live: 'active', unknown: 'wait', stopped: 'neutral', offline: 'neutral',
}

export function AutomationsPage() {
  const automations = useQuery(automationsQuery)
  const streamers = useQuery(streamersQuery)
  const watches = useQuery(automatedWatchesQuery)
  const live = useQuery(liveSessionsQuery)
  const settings = useQuery(settingsQuery)
  const { automate } = useAutomationCommands()
  const [editing, setEditing] = useState<Editing>()
  const profiles = streamers.data ?? []
  const automated = automations.data?.profiles ?? {}
  const rules = evaluationOrder(automations.data?.rules ?? [])
  const watched = profiles.filter((profile) => automated[profile.id])
  const unwatched = profiles.filter((profile) => !automated[profile.id] && (profile.channel_count ?? 1) > 0)
  const sessions = live.data?.sessions ?? []
  const watchedWatches = (watches.data ?? []).filter((watch) => watch.profile_id && automated[watch.profile_id])
  const ready = streamers.data !== undefined && automations.data !== undefined
  const hasStatus = watches.data !== undefined && live.data !== undefined
  const watching = settings.data?.operational.live_enabled
  const canSummarize = ready && watching !== undefined && (!watched.length || !watching || hasStatus)

  return <section className="automations-page" aria-labelledby="automations-heading">
    <header className="automation-title">
      <div>
        <h1 id="automations-heading" className="text-3xl">Automations</h1>
        <p className="automation-summary" aria-live="polite">
          {canSummarize ? watchSummary(watchedWatches, sessions, watched.length, watching)
            : watches.isError || live.isError || settings.isError || streamers.isError || automations.isError
              ? 'Live status unavailable' : 'Loading live status…'}
        </p>
      </div>
      <LiveWatchingSwitch enabled={watching} />
    </header>
    <QueryError query={settings} what="live watching settings" />

    <section className="automation-section" aria-labelledby="automated-streamers">
      <div className="automation-section-head">
        <h2 id="automated-streamers">Watching</h2>
        <AddStreamerDialog label="New streamer"
          onAdded={(profile) => automate.mutate({ profileId: profile.id, enabled: true, name: profile.name })} />
      </div>
      <CommandError error={automate.error} />
      <QueryError query={streamers} what="streamers" />
      <QueryError query={automations} what="automations" />
      {watched.length > 0 && <>
        <QueryError query={watches} what="watched channels" />
        <QueryError query={live} what="recording status" />
      </>}
      {!ready && !streamers.isError && !automations.isError && <SkeletonRows count={2} className="settings-rows" />}
      {ready && <div className="automation-list settings-rows">
        {watched.length > 0
          ? <>
            <div className="watch-columns watch-grid" aria-hidden="true">
              <span>Streamer</span><span>Live status</span><span>Channel controls</span><span>Watch</span>
            </div>
            <ul role="list" aria-label="Watched streamers">
              {watchedStreamers(watched, watchedWatches, sessions).map((row) => <WatchedRow
                key={row.profile.id} row={row} rules={rules} hasStatus={hasStatus}
                addRule={() => setEditing({ profileId: row.profile.id })} />)}
            </ul>
          </>
          : <div className="automation-empty">
            <p className="font-medium">Nobody is watched yet</p>
            <p>{unwatched.length ? 'Choose a streamer below to watch their linked channels.' : 'Add a streamer from a YouTube or Twitch link to start watching.'}</p>
          </div>}
        <WatchAnother profiles={unwatched} />
      </div>}
    </section>

    <section className="automation-section" aria-labelledby="automation-rules">
      <div className="automation-section-head">
        <div>
          <h2 id="automation-rules">Recording rules</h2>
          <p>Streamer rules run before shared rules. The first match decides whether to record.</p>
        </div>
        <Button size="sm" variant="outline" type="button" onClick={() => setEditing({})}><Plus aria-hidden="true" />New rule</Button>
      </div>
      {automations.data !== undefined && (rules.length
        ? <RuleGroups rules={rules} profiles={profiles} edit={(rule) => setEditing({ rule })} />
        : <NoRules />)}
    </section>
    <RuleDialog open={editing !== undefined} rule={editing?.rule} profileId={editing?.profileId}
      onOpenChange={(open) => { if (!open) setEditing(undefined) }} />
  </section>
}

function LiveWatchingSwitch({ enabled }: { enabled: boolean | undefined }) {
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: (live_enabled: boolean) => saveSettings({ live_enabled }),
    scope: { id: settingsQuery.queryKey[0] },
    onSuccess: (saved) => cache.setQueryData(settingsQuery.queryKey, saved),
  })
  if (enabled === undefined) return null
  return <div className="automation-master">
    <label htmlFor="live-watching">Live watching</label>
    <Switch id="live-watching"
      checked={enabled} disabled={save.isPending} onCheckedChange={(checked) => save.mutate(checked)} />
    {save.error && <div className="automation-error"><CommandError error={save.error} /></div>}
  </div>
}

function WatchedRow({ row, rules, hasStatus, addRule }: {
  row: WatchedStreamer; rules: Rule[]; hasStatus: boolean; addRule: () => void
}) {
  const { automate, watchState } = useAutomationCommands()
  const [expanded, setExpanded] = useState(false)
  const channelsId = useId()
  const { profile, channels, focus } = row
  const multiple = channels.length > 1
  const recordable = rules.some((rule) => rule.enabled && rule.actions.record && (rule.profile_id === null || rule.profile_id === profile.id))
  const change = (id: string, scope: 'capture' | 'candidates', enabled: boolean) => watchState.mutate({ id, scope, enabled })

  return <li>
    <div className="watch-grid watch-row">
      <div className="watch-identity">
        <ProfileAvatar name={profile.name} url={profile.avatar_url} platform={profile.provider} />
        <div className="watch-name">
          <Link to={`/streamers/${encodeURIComponent(profile.id)}`} title={profile.name}>{profile.name}</Link>
          {channels.length > 0 && <span className="watch-platforms" role="img" aria-label={`Channels: ${channels.map(({ watch }) => channelLabel(watch)).join(', ')}`}>
            {[...new Set(channels.map(({ watch }) => watch.provider))].map((platform) =>
              <PlatformMark key={platform} platform={platform} size={14} />)}
          </span>}
        </div>
      </div>
      <div className="watch-status">
        {focus
          ? <WatchStatus {...focus} streamerName={profile.name} showChannel={multiple} />
          : <span className="watch-detail">{hasStatus ? 'No channels checked yet' : 'Live status unavailable'}</span>}
        {!recordable && <span className="watch-rule-hint">No rule records them
          <button type="button" className="automation-inline-action" onClick={addRule}>Add a rule</button>
        </span>}
      </div>
      <div className="watch-actions">
        {multiple
          ? <Button size="sm" variant="ghost" type="button" aria-expanded={expanded} aria-controls={channelsId}
            onClick={() => setExpanded(!expanded)}>{channels.length} channels<ChevronDown aria-hidden="true" /></Button>
          : focus && <ChannelActions {...focus} pending={watchState.isPending} change={change} />}
      </div>
      <label className="watch-switch">
        <span aria-hidden="true">Watch</span>
        <Switch size="sm" checked aria-label={`Watch ${profile.name}`} disabled={automate.isPending}
          onCheckedChange={() => automate.mutate({ profileId: profile.id, enabled: false, name: profile.name })} />
      </label>
      {(automate.error || watchState.error) && <div className="automation-error"><CommandError error={automate.error || watchState.error} /></div>}
    </div>
    {multiple && <ul id={channelsId} className="watch-channels" role="list" aria-label={`${profile.name}’s channels`} hidden={!expanded}>
      {channels.map((channel) => <li key={channel.watch.id} className="watch-grid watch-channel">
        <span className="watch-channel-name"><PlatformMark platform={channel.watch.provider} size={14} />{channelLabel(channel.watch)}</span>
        <div className="watch-status"><WatchStatus {...channel} streamerName={profile.name} /></div>
        <div className="watch-actions"><ChannelActions {...channel} pending={watchState.isPending} change={change} /></div>
      </li>)}
    </ul>}
  </li>
}

function WatchStatus({ state, watch, streamerName, showChannel = false }: {
  state: ChannelStatus; watch: AutomatedWatch; streamerName: string; showChannel?: boolean
}) {
  const channel = showChannel ? channelLabel(watch) : undefined
  const streamUrl = watch.enabled && !watch.stale && watch.observed_state === 'live'
    ? externalUrl(watch.observation?.original_url)
    : undefined
  return <>
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="automation-state"><span className="status-dot" data-tone={statusTones[state.tone]} aria-hidden="true" />{state.label}</span>
      {streamUrl && <a href={streamUrl} target="_blank" rel="noreferrer"
        aria-label={`Open stream for ${streamerName} on ${platformNames[watch.provider]}`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-4 hover:text-ink">
        Open stream <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
      </a>}
    </div>
    {(state.detail || channel) && <span className="watch-detail">{[channel, state.detail].filter(Boolean).join(' · ')}</span>}
  </>
}

function ChannelActions({ watch, state, pending, change }: {
  watch: AutomatedWatch; state: ChannelStatus; pending: boolean
  change: (id: string, scope: 'capture' | 'candidates', enabled: boolean) => void
}) {
  if (state.tone === 'stopped') return <Button size="sm" variant="outline" type="button" disabled={pending}
    onClick={() => change(watch.id, 'capture', true)}>Watch again</Button>
  if (state.tone !== 'recording') return null
  return <>
    <Button size="sm" variant="outline" type="button" disabled={pending}
      onClick={() => change(watch.id, 'candidates', !watch.candidate_enabled)}>
      {watch.candidate_enabled ? 'Pause clipping' : 'Resume clipping'}</Button>
    <Button size="sm" variant="ghost" type="button" disabled={pending}
      onClick={() => change(watch.id, 'capture', false)}>Stop recording</Button>
  </>
}

// Starting to watch someone is a choice of streamer, not a switch on every profile.
function WatchAnother({ profiles }: { profiles: Profile[] }) {
  const { automate } = useAutomationCommands()
  const [chosen, setChosen] = useState('')
  if (!profiles.length) return null
  const pick = profiles.find((profile) => profile.id === chosen)
  return <form className="automation-add" onSubmit={(event) => {
    event.preventDefault()
    if (pick) automate.mutate({ profileId: pick.id, enabled: true, name: pick.name }, { onSuccess: () => setChosen('') })
  }}>
    <label htmlFor="watch-existing">Watch an existing streamer</label>
    <StreamerPicker id="watch-existing" label="Streamer to watch" placeholder="Choose a streamer"
      choices={[]} profileIds={new Set(profiles.map((profile) => profile.id))} value={pick?.id ?? ''}
      onChange={setChosen} disabled={automate.isPending} />
    <Button size="sm" type="submit" disabled={!pick || automate.isPending}>{automate.isPending ? 'Adding…' : 'Watch'}</Button>
    <CommandError error={automate.error} />
  </form>
}

function NoRules() {
  const { save } = useAutomationCommands()
  return <div className="automation-empty rounded-lg border border-dashed border-line">
    <p className="font-medium">No recording rules yet</p>
    <p>Watched streams stay unrecorded until a rule matches.</p>
    <Button size="sm" variant="outline" type="button" disabled={save.isPending} onClick={() => save.mutate({ input: everyoneRule })}>
      Record every live stream</Button>
    <CommandError error={save.error} />
  </div>
}

// A streamer's own rules are always tried before rules for everyone, so the list shows them that way.
function RuleGroups({ rules, profiles, edit }: { rules: Rule[]; profiles: Profile[]; edit: (rule: Rule) => void }) {
  const names = new Map(profiles.map((profile) => [profile.id, profile.name]))
  const groups = [...new Set(rules.map((rule) => rule.profile_id))]
  return <div className="automation-rule-groups">
    {groups.map((profileId) => {
      const title = profileId === null ? 'For every watched streamer' : `Only for ${names.get(profileId) ?? 'a removed streamer'}`
      return <section key={profileId ?? 'everyone'} className="automation-rule-group">
        <h3>{title}</h3>
        <RuleList rules={rules} group={rules.filter((rule) => rule.profile_id === profileId)} edit={edit} label={title} />
      </section>
    })}
  </div>
}

function RuleList({ rules, group, edit, label }: { rules: Rule[]; group: Rule[]; edit: (rule: Rule) => void; label: string }) {
  const { save, remove, reorder } = useAutomationCommands()
  const [confirming, setConfirming] = useState<string>()
  // Moving swaps two neighbours in the group; every rule is sent, since the backend orders them all at once.
  function move(rule: Rule, offset: number) {
    const neighbour = group[group.indexOf(rule) + offset]
    if (!neighbour) return
    const ids = rules.map((item) => item.id)
    const from = ids.indexOf(rule.id)
    const to = ids.indexOf(neighbour.id)
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    reorder.mutate(ids)
  }
  return <div>
    <ol className="automation-list settings-rows" role="list" aria-label={label}>
      {group.map((rule, index) => <li key={rule.id} className="rule-row" data-disabled={!rule.enabled || undefined}>
        <span className="rule-order" aria-hidden="true">{index + 1}</span>
        <div className="rule-copy">
          <p className="rule-name">{rule.name}{!rule.enabled && <span>Off</span>}</p>
          <p>{conditionPhrases(rule.conditions).join(' · ')}</p>
          <p className="rule-outcome">{actionPhrase(rule.actions)}</p>
        </div>
        <div className="rule-controls">
          <Switch size="sm" checked={rule.enabled} aria-label={`${rule.enabled ? 'Turn off' : 'Turn on'} ${rule.name}`} disabled={save.isPending}
            onCheckedChange={(enabled) => save.mutate({ id: rule.id, input: { name: rule.name, profile_id: rule.profile_id, enabled, conditions: rule.conditions, actions: rule.actions } })} />
          {group.length > 1 && <>
            <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} up`} disabled={reorder.isPending || index === 0}
              onClick={() => move(rule, -1)}><ArrowUp aria-hidden="true" /></Button>
            <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} down`} disabled={reorder.isPending || index === group.length - 1}
              onClick={() => move(rule, 1)}><ArrowDown aria-hidden="true" /></Button>
          </>}
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Edit ${rule.name}`} onClick={() => edit(rule)}><Pencil aria-hidden="true" /></Button>
          {confirming === rule.id
            ? <span className="rule-delete-confirm">
              <Button size="sm" variant="ghost" type="button" onClick={() => setConfirming(undefined)}>Cancel</Button>
              <Button size="sm" variant="destructive" type="button" disabled={remove.isPending}
                onClick={() => remove.mutate({ id: rule.id, name: rule.name }, { onSuccess: () => setConfirming(undefined) })}>Delete</Button>
            </span>
            : <Button size="icon-sm" variant="ghost" type="button" aria-label={`Delete ${rule.name}`} onClick={() => setConfirming(rule.id)}>
              <Trash2 aria-hidden="true" /></Button>}
        </div>
      </li>)}
    </ol>
    <CommandError error={save.error || reorder.error || remove.error} />
  </div>
}
