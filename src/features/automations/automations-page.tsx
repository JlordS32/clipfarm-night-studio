import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { QueryError, WorkspaceNotice } from '../../shared/feedback'
import { PlatformMark } from '../../shared/platform-mark'
import { SkeletonRows } from '../../shared/skeleton'
import { settingsQuery } from '../settings'
import { ProfileAvatar, streamersQuery } from '../streamers'
import { automatedWatchesQuery, automationsQuery, liveSessionsQuery, type AutomatedWatch, type LiveSession, type Rule } from './api'
import { actionPhrase, channelState, conditionPhrases } from './presentation'
import { RuleDialog } from './rule-dialog'
import { useAutomationCommands } from './use-automation-commands'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

type Editing = { rule?: Rule } | undefined

// Streamers watched around the clock, what each channel is doing now, and the rules that decide what gets recorded.
export function AutomationsPage() {
  const automations = useQuery(automationsQuery)
  const streamers = useQuery(streamersQuery)
  const watches = useQuery(automatedWatchesQuery)
  const live = useQuery(liveSessionsQuery)
  const settings = useQuery(settingsQuery)
  const [editing, setEditing] = useState<Editing>()
  const profiles = streamers.data ?? []
  const automated = automations.data?.profiles ?? {}
  const watching = settings.data?.operational.live_enabled
  const names = new Map(profiles.map((profile) => [profile.id, profile.name]))
  const ordered = [...profiles].sort((a, b) => Number(automated[b.id] ?? false) - Number(automated[a.id] ?? false) || a.name.localeCompare(b.name))

  return <section className="grid gap-8" aria-labelledby="automations-heading">
    <div>
      <h1 id="automations-heading" className="text-3xl">Automations</h1>
      <p className="mt-1 max-w-[64ch] text-muted-foreground">Watch streamers around the clock. Rules decide which of their live streams ClipFarm records.</p>
    </div>
    {watching === false && <WorkspaceNotice tone="quiet" title="Live watching is off"
      action={<Button asChild size="sm" variant="outline"><Link to="/settings/general#live">Open Settings</Link></Button>}>
      Nothing is checked or recorded until you switch on Watch live streams in Settings.
    </WorkspaceNotice>}

    <section className="grid gap-3" aria-labelledby="automated-streamers">
      <div>
        <h2 id="automated-streamers" className="text-lg font-medium">Streamers</h2>
        <p className="text-sm text-muted-foreground">Automate a streamer to watch every channel linked to them.</p>
      </div>
      <QueryError query={streamers} what="streamers" />
      <QueryError query={automations} what="automations" />
      {(streamers.isPending || automations.isPending) && <SkeletonRows count={3} className="settings-rows" />}
      {streamers.isSuccess && automations.isSuccess && (profiles.length
        ? <ul className="automation-list" aria-label="Streamers">
          {ordered.map((profile) => <StreamerRow key={profile.id} profile={profile} automated={automated[profile.id] ?? false}
            watches={(watches.data ?? []).filter((watch) => watch.profile_id === profile.id)} sessions={live.data?.sessions ?? []} />)}
        </ul>
        : <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">
          No streamers yet. <Link className="text-ink underline-offset-4 hover:underline" to="/streamers">Add one on the Streamers page</Link> with their channel link.
        </p>)}
    </section>

    <section className="grid gap-3" aria-labelledby="automation-rules">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="automation-rules" className="text-lg font-medium">Rules</h2>
          <p className="max-w-[64ch] text-sm text-muted-foreground">Tried in order whenever an automated streamer is live. A streamer’s own rules come first, then rules for everyone; the first that matches decides. With none matching, the stream is only watched.</p>
        </div>
        <Button size="sm" type="button" onClick={() => setEditing({})}><Plus aria-hidden="true" />New rule</Button>
      </div>
      {automations.isSuccess && (automations.data.rules.length
        ? <RuleList rules={automations.data.rules} names={names} edit={(rule) => setEditing({ rule })} />
        : <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">No rules yet, so automated streamers are watched but never recorded. Add one such as “Record every live stream”.</p>)}
    </section>
    <RuleDialog open={editing !== undefined} rule={editing?.rule} streamers={profiles}
      onOpenChange={(open) => { if (!open) setEditing(undefined) }} />
  </section>
}

function StreamerRow({ profile, automated, watches, sessions }: {
  profile: { id: string; name: string; avatar_url?: string | null; provider?: string | null; channel_count?: number }
  automated: boolean; watches: AutomatedWatch[]; sessions: LiveSession[]
}) {
  const { automate, watchState } = useAutomationCommands()
  const busy = automate.isPending && automate.variables?.profileId === profile.id
  return <li className="automation-row" data-automated={automated || undefined}>
    <div className="automation-row-head">
      <ProfileAvatar name={profile.name} url={profile.avatar_url} platform={profile.provider} />
      <div className="min-w-0">
        <Link className="font-medium hover:underline" to={`/streamers/${encodeURIComponent(profile.id)}`}>{profile.name}</Link>
        <p className="text-sm text-muted-foreground">{automated ? 'Watched around the clock' : profile.channel_count === 0 ? 'No linked channels' : 'Not automated'}</p>
      </div>
      <Switch checked={automated} disabled={busy || profile.channel_count === 0} aria-label={`Automate ${profile.name}`}
        onCheckedChange={(enabled) => automate.mutate({ profileId: profile.id, enabled, name: profile.name })} />
    </div>
    {automated && watches.length > 0 && <ul className="automation-channels" aria-label={`${profile.name}’s channels`}>
      {watches.map((watch) => {
        const session = sessions.find((item) => item.watch_id === watch.id && item.state !== 'ended')
        const state = channelState(watch, session)
        const recording = state.tone === 'recording'
        return <li key={watch.id} className="automation-channel">
          <PlatformMark platform={watch.provider} size={14} />
          <span className="truncate text-sm">{watch.channel_id}</span>
          <span className="automation-state" data-tone={state.tone}><span className="automation-dot" aria-hidden="true" />{state.label}</span>
          {state.detail && <span className="automation-detail">{state.detail}</span>}
          <span className="automation-actions">
            {recording && <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
              onClick={() => watchState.mutate({ id: watch.id, scope: 'candidates', enabled: !watch.candidate_enabled })}>
              {watch.candidate_enabled ? 'Pause clipping' : 'Resume clipping'}</Button>}
            {watch.enabled
              ? recording && <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
                onClick={() => watchState.mutate({ id: watch.id, scope: 'capture', enabled: false })}>Stop recording</Button>
              : <Button size="xs" variant="outline" type="button" disabled={watchState.isPending}
                onClick={() => watchState.mutate({ id: watch.id, scope: 'capture', enabled: true })}>Watch again</Button>}
          </span>
        </li>
      })}
    </ul>}
  </li>
}

function RuleList({ rules, names, edit }: { rules: Rule[]; names: Map<string, string>; edit: (rule: Rule) => void }) {
  const { save, remove, reorder } = useAutomationCommands()
  const [confirming, setConfirming] = useState<string>()
  // Moving only swaps within one scope, since a streamer's rules are always tried before rules for everyone.
  function move(index: number, offset: number) {
    const target = index + offset
    if (rules[target]?.profile_id !== rules[index].profile_id) return
    const ids = rules.map((rule) => rule.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    reorder.mutate(ids)
  }
  return <ol className="automation-list" aria-label="Rules">
    {rules.map((rule, index) => {
      const scope = rule.profile_id ? names.get(rule.profile_id) ?? 'A removed streamer' : 'Every automated streamer'
      return <li key={rule.id} className="rule-row" data-disabled={!rule.enabled || undefined}>
        <span className="rule-order" aria-hidden="true">{index + 1}</span>
        <div className="min-w-0">
          <p className="font-medium">{rule.name}<span className="ml-2 text-sm font-normal text-muted-foreground">{scope}</span></p>
          <p className="rule-phrases">{conditionPhrases(rule.conditions).join(' · ')}</p>
          <p className="text-sm text-muted-foreground">{actionPhrase(rule.actions)}</p>
        </div>
        <div className="rule-controls">
          <Switch checked={rule.enabled} aria-label={`${rule.enabled ? 'Turn off' : 'Turn on'} ${rule.name}`} disabled={save.isPending}
            onCheckedChange={(enabled) => save.mutate({ id: rule.id, input: { name: rule.name, profile_id: rule.profile_id, enabled, conditions: rule.conditions, actions: rule.actions } })} />
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} up`} disabled={reorder.isPending || rules[index - 1]?.profile_id !== rule.profile_id}
            onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Move ${rule.name} down`} disabled={reorder.isPending || rules[index + 1]?.profile_id !== rule.profile_id}
            onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
          <Button size="icon-sm" variant="ghost" type="button" aria-label={`Edit ${rule.name}`} onClick={() => edit(rule)}><Pencil aria-hidden="true" /></Button>
          {confirming === rule.id
            ? <Button size="sm" variant="destructive" type="button" disabled={remove.isPending}
              onClick={() => remove.mutate({ id: rule.id, name: rule.name }, { onSettled: () => setConfirming(undefined) })}>Delete</Button>
            : <Button size="icon-sm" variant="ghost" type="button" aria-label={`Delete ${rule.name}`} onClick={() => setConfirming(rule.id)}>
              <Trash2 aria-hidden="true" /></Button>}
        </div>
      </li>
    })}
  </ol>
}
