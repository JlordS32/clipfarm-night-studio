import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { CommandError, QueryError } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { Select } from '../../shared/select'
import { SkeletonRows } from '../../shared/skeleton'
import { saveSettings, settingsQuery } from '../settings'
import { AddStreamerDialog, ProfileAvatar, streamersQuery } from '../streamers'
import {
  automatedWatchesQuery, automationsQuery, blankActions, blankConditions, liveSessionsQuery,
  type AutomatedWatch, type LiveSession, type Rule,
} from './api'
import { actionPhrase, channelLabel, channelState, conditionPhrases, evaluationOrder, watchSummary } from './presentation'
import { RuleDialog } from './rule-dialog'
import { useAutomationCommands } from './use-automation-commands'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

type Profile = { id: string; name: string; avatar_url?: string | null; provider?: string | null; channel_count?: number }
type Editing = { rule?: Rule; profileId?: string } | undefined
const everyoneRule = { name: 'Record every live stream', profile_id: null, enabled: true, conditions: blankConditions, actions: blankActions }

// Who is watched, what each channel is doing now, and the rules that decide what gets recorded.
export function AutomationsPage() {
  const automations = useQuery(automationsQuery)
  const streamers = useQuery(streamersQuery)
  const watches = useQuery(automatedWatchesQuery)
  const live = useQuery(liveSessionsQuery)
  const [editing, setEditing] = useState<Editing>()
  const profiles = streamers.data ?? []
  const automated = automations.data?.profiles ?? {}
  const rules = evaluationOrder(automations.data?.rules ?? [])
  const watched = profiles.filter((profile) => automated[profile.id]).sort((a, b) => a.name.localeCompare(b.name))
  const unwatched = profiles.filter((profile) => !automated[profile.id] && (profile.channel_count ?? 1) > 0)
  const sessions = live.data?.sessions ?? []
  const watchedWatches = (watches.data ?? []).filter((watch) => watch.profile_id && automated[watch.profile_id])
  const ready = streamers.isSuccess && automations.isSuccess
  const watching = useQuery(settingsQuery).data?.operational.live_enabled !== false

  return <section className="grid gap-10" aria-labelledby="automations-heading">
    <header className="automation-title">
      <div className="min-w-0">
        <h1 id="automations-heading" className="text-3xl">Automations</h1>
        <WatchSummary watches={watchedWatches} sessions={sessions} watchedCount={watched.length} watching={watching} />
      </div>
      <LiveWatchingSwitch />
    </header>

    <section className="grid gap-3" aria-labelledby="automated-streamers">
      <div className="automation-section-head">
        <h2 id="automated-streamers" className="text-lg font-medium">Watching</h2>
        <AddNewStreamer />
      </div>
      <QueryError query={streamers} what="streamers" />
      <QueryError query={automations} what="automations" />
      {!ready && !streamers.isError && !automations.isError && <SkeletonRows count={2} className="settings-rows" />}
      {ready && <div className="automation-list">
        {watched.length > 0
          ? <ul aria-label="Watched streamers">
            {watched.map((profile) => <WatchedRow key={profile.id} profile={profile} rules={rules}
              watches={watchedWatches.filter((watch) => watch.profile_id === profile.id)} sessions={sessions}
              addRule={() => setEditing({ profileId: profile.id })} />)}
          </ul>
          : <p className="automation-empty">Nobody is watched yet. Pick a streamer below; ClipFarm then checks every channel linked to them, day and night.</p>}
        <WatchAnother profiles={unwatched} />
      </div>}
    </section>

    <section className="grid gap-3" aria-labelledby="automation-rules">
      <div className="automation-section-head">
        <div>
          <h2 id="automation-rules" className="text-lg font-medium">Rules</h2>
          <p className="text-sm text-muted-foreground">Tried top to bottom while a watched streamer is live. The first that matches decides; with none, the stream is only watched.</p>
        </div>
        <Button size="sm" variant="outline" type="button" onClick={() => setEditing({})}><Plus aria-hidden="true" />New rule</Button>
      </div>
      {automations.isSuccess && (rules.length
        ? <RuleGroups rules={rules} profiles={profiles} edit={(rule) => setEditing({ rule })} />
        : <NoRules />)}
    </section>
    <RuleDialog open={editing !== undefined} rule={editing?.rule} profileId={editing?.profileId} streamers={profiles}
      onOpenChange={(open) => { if (!open) setEditing(undefined) }} />
  </section>
}

// The answer to "what is happening now", read before anything else.
function WatchSummary({ watches, sessions, watchedCount, watching }: {
  watches: AutomatedWatch[]; sessions: LiveSession[]; watchedCount: number; watching: boolean
}) {
  return <p className="mt-1 text-muted-foreground" aria-live="polite">{watchSummary(watches, sessions, watchedCount, watching)}</p>
}

// The same switch as Settings > Live, here because it is the one this page depends on.
function LiveWatchingSwitch() {
  const settings = useQuery(settingsQuery)
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: (live_enabled: boolean) => saveSettings({ live_enabled }),
    scope: { id: settingsQuery.queryKey[0] },
    onSuccess: (saved) => cache.setQueryData(settingsQuery.queryKey, saved),
  })
  const enabled = settings.data?.operational.live_enabled
  if (enabled === undefined) return null
  return <div className="automation-master" data-on={enabled || undefined}>
    <label htmlFor="live-watching" className="grid">
      <span className="font-medium">Live watching</span>
      <span className="text-sm text-muted-foreground">{enabled ? 'Checking channels around the clock' : 'Off: nothing is checked or recorded'}</span>
    </label>
    <Switch id="live-watching" checked={enabled} disabled={save.isPending} onCheckedChange={(checked) => save.mutate(checked)} />
    {save.error ? <div className="col-span-2"><CommandError error={save.error} /></div> : null}
  </div>
}

function WatchedRow({ profile, rules, watches, sessions, addRule }: {
  profile: Profile; rules: Rule[]; watches: AutomatedWatch[]; sessions: LiveSession[]; addRule: () => void
}) {
  const { automate, watchState } = useAutomationCommands()
  const applying = rules.filter((rule) => rule.enabled && (rule.profile_id === null || rule.profile_id === profile.id))
  const recording = applying.filter((rule) => rule.actions.record)
  // Rules for everyone are listed below; a row only names its rules when the streamer has their own.
  const ownRules = applying.some((rule) => rule.profile_id === profile.id)
  return <li className="automation-row">
    <ProfileAvatar name={profile.name} url={profile.avatar_url} platform={profile.provider} />
    <div className="min-w-0">
      <Link className="font-medium hover:underline" to={`/streamers/${encodeURIComponent(profile.id)}`}>{profile.name}</Link>
      {!recording.length
        ? <p className="text-sm text-status-wait">No rule records {profile.name} yet
          <button type="button" className="automation-inline-action" onClick={addRule}>Add a rule</button></p>
        : ownRules && <p className="truncate text-sm text-muted-foreground">Rules: {applying.map((rule) => `“${rule.name}”`).join(', then ')}</p>}
      {watches.length > 0 && <ul className="automation-channels" aria-label={`${profile.name}’s channels`}>
      {watches.map((watch) => {
        const session = sessions.find((item) => item.watch_id === watch.id && item.state !== 'ended')
        const state = channelState(watch, session)
        const isRecording = state.tone === 'recording'
        return <li key={watch.id} className="automation-channel">
          <PlatformMark platform={watch.provider} size={14} />
          <span className="truncate text-sm text-muted-foreground">{channelLabel(watch)}</span>
          <span className="automation-state" data-tone={state.tone}><span className="automation-dot" aria-hidden="true" />{state.label}</span>
          {state.detail ? <span className="automation-detail">{state.detail}</span> : <span />}
          <span className="automation-actions">
            {isRecording && <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
              onClick={() => watchState.mutate({ id: watch.id, scope: 'candidates', enabled: !watch.candidate_enabled })}>
              {watch.candidate_enabled ? 'Pause clipping' : 'Resume clipping'}</Button>}
            {watch.enabled
              ? isRecording && <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
                onClick={() => watchState.mutate({ id: watch.id, scope: 'capture', enabled: false })}>Stop recording</Button>
              : <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
                onClick={() => watchState.mutate({ id: watch.id, scope: 'capture', enabled: true })}>Watch again</Button>}
          </span>
        </li>
      })}
      </ul>}
    </div>
    <Switch checked aria-label={`Watch ${profile.name}`} disabled={automate.isPending}
      onCheckedChange={() => automate.mutate({ profileId: profile.id, enabled: false, name: profile.name })} />
  </li>
}

// A streamer added here is watched straight away.
function AddNewStreamer() {
  const { automate } = useAutomationCommands()
  return <AddStreamerDialog label="New streamer"
    onAdded={(profile) => automate.mutate({ profileId: profile.id, enabled: true, name: profile.name })} />
}

// Starting to watch someone is a choice of streamer, not a switch on every profile.
function WatchAnother({ profiles }: { profiles: Profile[] }) {
  const { automate } = useAutomationCommands()
  const [chosen, setChosen] = useState('')
  const options = profiles.map((profile) => ({ value: profile.id, label: profile.name }))
  if (!options.length) return null
  const pick = profiles.find((profile) => profile.id === chosen)
  return <div className="automation-add">
    <Select aria-label="Streamer to watch" placeholder="Choose a streamer to watch" options={options} value={chosen} onChange={setChosen} className="mt-0" />
    <Button size="sm" type="button" disabled={!pick || automate.isPending}
      onClick={() => pick && automate.mutate({ profileId: pick.id, enabled: true, name: pick.name }, { onSuccess: () => setChosen('') })}>
      Watch</Button>
    <CommandError error={automate.error} />
  </div>
}

function NoRules() {
  const { save } = useAutomationCommands()
  return <div className="automation-list automation-empty grid gap-3 justify-items-start">
    <p>No rules yet, so watched streamers are never recorded. Start with one that records every live stream, then narrow it down.</p>
    <Button size="sm" type="button" disabled={save.isPending} onClick={() => save.mutate({ input: everyoneRule })}>
      <Plus aria-hidden="true" />Record every live stream</Button>
    <CommandError error={save.error} />
  </div>
}

// A streamer's own rules are always tried before rules for everyone, so the list shows them that way.
function RuleGroups({ rules, profiles, edit }: { rules: Rule[]; profiles: Profile[]; edit: (rule: Rule) => void }) {
  const names = new Map(profiles.map((profile) => [profile.id, profile.name]))
  const groups = [...new Set(rules.map((rule) => rule.profile_id))]
  return <div className="mt-2 grid gap-5">
    {groups.map((profileId) => {
      const title = profileId === null ? 'For every watched streamer' : `Only for ${names.get(profileId) ?? 'a removed streamer'}`
      return <section key={profileId ?? 'everyone'} aria-label={title} className="grid gap-2">
        <h3 className="text-sm text-muted-foreground">{title}</h3>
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
  return <ol className="automation-list" aria-label={label}>
    {group.map((rule, index) => <li key={rule.id} className="rule-row" data-disabled={!rule.enabled || undefined}>
      <span className="rule-order" aria-hidden="true">{index + 1}</span>
      <div className="min-w-0">
        <p className="font-medium">{rule.name}{!rule.enabled && <span className="ml-2 text-sm font-normal text-muted-foreground">Off</span>}</p>
        <p className="rule-phrases">{conditionPhrases(rule.conditions).join(' · ')}</p>
        <p className="text-sm text-muted-foreground">{actionPhrase(rule.actions)}</p>
      </div>
      <div className="rule-controls">
        <Switch checked={rule.enabled} aria-label={`${rule.enabled ? 'Turn off' : 'Turn on'} ${rule.name}`} disabled={save.isPending}
          onCheckedChange={(enabled) => save.mutate({ id: rule.id, input: { name: rule.name, profile_id: rule.profile_id, enabled, conditions: rule.conditions, actions: rule.actions } })} />
        {group.length > 1 && <>
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} up`} disabled={reorder.isPending || index === 0}
            onClick={() => move(rule, -1)}><ArrowUp aria-hidden="true" /></Button>
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} down`} disabled={reorder.isPending || index === group.length - 1}
            onClick={() => move(rule, 1)}><ArrowDown aria-hidden="true" /></Button>
        </>}
        <Button size="icon-sm" variant="ghost" type="button" aria-label={`Edit ${rule.name}`} onClick={() => edit(rule)}><Pencil aria-hidden="true" /></Button>
        {confirming === rule.id
          ? <Button size="sm" variant="destructive" type="button" disabled={remove.isPending}
            onClick={() => remove.mutate({ id: rule.id, name: rule.name }, { onSettled: () => setConfirming(undefined) })}>Delete</Button>
          : <Button size="icon-sm" variant="ghost" type="button" aria-label={`Delete ${rule.name}`} onClick={() => setConfirming(rule.id)}>
            <Trash2 aria-hidden="true" /></Button>}
      </div>
    </li>)}
  </ol>
}
