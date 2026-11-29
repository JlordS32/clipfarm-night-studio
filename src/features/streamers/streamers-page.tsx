import { useState } from 'react'
import { Loading, Skeleton, SkeletonRows } from '../../shared/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowUpRight, Search } from 'lucide-react'
import { QueryError, CommandError, ReadNotice } from '../../shared/feedback'
import { dateLabel, externalUrl, sentence } from '../../shared/presentation'
import { PlatformMark } from '../../shared/platform-mark'
import { platformOf, recordingThumbnail } from '../../shared/platform'
import { RecordingThumbnail } from '../../shared/recording-thumbnail'
import { useToast } from '../../shared/use-toast'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  maximumNameLength, maximumNotesLength, mergeStreamers, profileQueryParam, streamerQuery, streamersQuery,
  updateStreamer, type StreamerDetail, type StreamerSummary,
} from './api'
import { AddStreamerDialog } from './add-streamer-dialog'
import { LinkedChannels } from './linked-channels'
import { AvatarEditor, ProfileAvatar } from './profile-avatar'
import {
  activityOptions, filterStreamers, platformOptions, readStreamerFilters, streamerSortOptions, type StreamerFilters,
} from './streamer-filters'

const recentRecordingsShown = 6
const maximumSearchLength = 100
const recordingTones: Record<string, string> = { queued: 'wait', scanning: 'active', ready: 'live', partial: 'wait', failed: 'alert' }
const recordingStates: Record<string, string> = {
  queued: 'Waiting to scan', scanning: 'Scanning', ready: 'Ready to pick', no_candidates: 'No moments',
  partial: 'Partly scanned', failed: 'Scan failed', cancelled: 'Stopped',
}

function countLabel(count: number, singular: string) {
  return `${count} ${count === 1 ? singular : `${singular}s`}`
}

function channelHandle(profile: StreamerSummary) {
  const channel = profile.handle ?? profile.channel_id
  const additional = (profile.channel_count ?? 0) - 1
  if (!channel) return 'No linked channels'
  return additional > 0 ? `${channel} · +${additional} more` : channel
}

export function StreamersPage() {
  const query = useQuery(streamersQuery)
  const [params, setParams] = useSearchParams()
  const filters = readStreamerFilters(params)
  const all = query.data ?? []
  const streamers = filterStreamers(all, filters)
  const filtered = Boolean(filters.q || filters.platform || filters.activity)
  function update(changes: Partial<StreamerFilters>) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(changes)) {
        if (value && !(key === 'sort' && value === 'name')) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace: true })
  }
  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Streamers</h1>
          <p className="mt-1 text-muted-foreground">Add a streamer from their channel link; scanning one of their recordings adds them too. Filter recordings, clips and clip jobs by the one you are working on.</p>
        </div>
        <AddStreamerDialog />
      </div>
      {all.length > 0 && <div className="flex flex-wrap items-center gap-2" role="search" aria-label="Streamer filters">
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" className="pl-9" aria-label="Search streamers" placeholder="Search names, handles and notes"
            maxLength={maximumSearchLength} value={params.get('q') ?? ''} onChange={(event) => update({ q: event.target.value })} />
        </label>
        <Select compact aria-label="Filter by platform" options={[...platformOptions]}
          value={filters.platform} onChange={(platform) => update({ platform })} />
        <Select compact aria-label="Filter by activity" options={[...activityOptions]}
          value={filters.activity} onChange={(activity) => update({ activity })} />
        <Select compact aria-label="Sort streamers" options={[...streamerSortOptions]}
          value={filters.sort} onChange={(sort) => update({ sort })} />
      </div>}
      {all.length > 0 && <p className="-mt-2 text-sm text-muted-foreground" aria-live="polite">
        {filtered ? `${streamers.length} of ${countLabel(all.length, 'streamer')}` : countLabel(all.length, 'streamer')}
        {filtered && <button type="button" className="ml-3 underline underline-offset-4 hover:text-ink"
          onClick={() => update({ q: '', platform: '', activity: '' })}>Clear filters</button>}
      </p>}
      {query.isPending && <Loading label="Loading streamers…"><SkeletonRows count={4} className="rounded-lg border border-line bg-panel" /></Loading>}
      <QueryError query={query} what="streamers" />
      {query.isSuccess && all.length === 0 && <p className="text-muted-foreground">No streamers yet. Add one from their channel link, or scan one of their recordings.</p>}
      {all.length > 0 && streamers.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">No streamers match these filters.</p>}
      {streamers.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line bg-panel" aria-label="Streamers">
        {streamers.map((streamer) => <li key={streamer.id}>
          <Link className="grid gap-1 p-4 hover:bg-ground sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6" to={`/streamers/${encodeURIComponent(streamer.id)}`}>
            <span className="flex min-w-0 items-center gap-3">
              <ProfileAvatar name={streamer.name} url={streamer.avatar_url} platform={streamer.provider} />
              <span className="min-w-0">
                <strong className="block font-medium wrap-anywhere">{streamer.name}</strong>
                <small className="flex items-center gap-1.5 text-sm text-muted-foreground wrap-anywhere">
                  {streamer.provider && <PlatformMark platform={streamer.provider} size={14} />}
                  {channelHandle(streamer)}
                </small>
              </span>
            </span>
            <span className="text-sm text-muted-foreground tabular-nums max-sm:pl-13">
              {countLabel(streamer.recording_count, 'recording')} · {countLabel(streamer.clip_count, 'clip')} · {countLabel(streamer.watch_count, 'watch')}
            </span>
          </Link>
        </li>)}
      </ul>}
    </section>
  )
}

function ProfileDetails({ profile }: { profile: StreamerDetail }) {
  const cache = useQueryClient()
  const notify = useToast()
  const save = useMutation({
    mutationFn: (changes: { name: string; notes: string | null }) => updateStreamer(profile.id, changes),
    onSuccess: () => {
      notify({ text: 'Streamer saved' })
      void cache.invalidateQueries({ queryKey: ['streamers'] })
    },
  })
  return (
    <form className="panel grid content-start gap-3" aria-labelledby="streamer-details" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const name = String(form.get('name') ?? '').trim()
      const notes = String(form.get('notes') ?? '').trim()
      if (name) save.mutate({ name, notes: notes || null })
    }}>
      <h2 id="streamer-details" className="font-medium">Profile</h2>
      <div className="grid gap-1">
        <label className="text-sm text-muted-foreground" htmlFor="streamer-name">Display name</label>
        <Input id="streamer-name" name="name" defaultValue={profile.name} maxLength={maximumNameLength} required />
      </div>
      <div className="grid gap-1">
        <label className="text-sm text-muted-foreground" htmlFor="streamer-notes">Notes</label>
        <Textarea id="streamer-notes" name="notes" defaultValue={profile.notes ?? ''} maxLength={maximumNotesLength} rows={3}
          placeholder="Their running jokes, regular crew, what makes a good clip. Not instructions for the editor." />
      </div>
      <Button className="justify-self-start" variant="outline" type="submit" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save profile'}
      </Button>
      <CommandError error={save.error} />
    </form>
  )
}

function MergeForm({ profile }: { profile: StreamerDetail }) {
  const others = useQuery(streamersQuery)
  const cache = useQueryClient()
  const notify = useToast()
  const navigate = useNavigate()
  const [chosen, setChosen] = useState('')
  const merge = useMutation({
    mutationFn: (targetId: string) => mergeStreamers(profile.id, targetId),
    onSuccess: (target) => {
      notify({ text: `Merged into ${target.name}` })
      void cache.invalidateQueries({ queryKey: ['streamers'] })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void cache.invalidateQueries({ queryKey: ['runs'] })
      void cache.invalidateQueries({ queryKey: ['clips'] })
      void navigate(`/streamers/${encodeURIComponent(target.id)}`, { replace: true })
    },
  })
  const options = (others.data ?? []).filter((item) => item.id !== profile.id).map((item) => ({
    value: item.id, label: item.channel_id ? `${item.name} · ${item.handle ?? item.channel_id}` : item.name,
  }))
  if (options.length === 0) return null
  return (
    <details className="panel group">
      <summary className="cursor-pointer text-sm text-muted-foreground hover:text-ink">Same person as another profile? Merge into another streamer</summary>
      <form className="mt-3 grid gap-2" aria-label="Merge streamer" onSubmit={(event) => {
        event.preventDefault()
        if (chosen) merge.mutate(chosen)
      }}>
        <p className="text-sm text-muted-foreground">Moves this streamer’s channels, recordings, clips and watches onto the selected profile, then deletes this one.</p>
        <Select aria-label="Streamer to keep" options={[{ value: '', label: 'Choose a streamer' }, ...options]}
          value={chosen} onChange={setChosen} disabled={merge.isPending} />
        <Button className="justify-self-start" variant="outline" type="submit"
          disabled={merge.isPending || !options.some((option) => option.value === chosen)}>
          {merge.isPending ? 'Merging…' : 'Merge'}
        </Button>
        <CommandError error={merge.error} />
        <ReadNotice query={others} what="streamer choices" />
      </form>
    </details>
  )
}

export function StreamerPage() {
  const { profileId } = useParams()
  return profileId ? <StreamerDetail key={profileId} profileId={profileId} /> : null
}

function StreamerDetail({ profileId }: { profileId: string }) {
  const query = useQuery(streamerQuery(profileId))
  const profile = query.data
  const filter = `?${profileQueryParam}=${encodeURIComponent(profileId)}`
  return (
    <section className="grid gap-6">
      <Link className="text-sm text-muted-foreground hover:text-ink" to="/streamers">← All streamers</Link>
      {query.isPending && <Loading label="Loading streamer…">
        <div className="grid gap-4">
          <div className="flex items-center gap-4"><Skeleton className="size-16 rounded-full" /><Skeleton className="h-8 w-48" /></div>
          <Skeleton className="h-14 w-2/3" />
          <SkeletonRows className="panel" />
        </div>
      </Loading>}
      <QueryError query={query} what="this streamer" />
      {profile && <>
        <header className="streamer-hero" data-platform={profile.provider ?? undefined}>
          <div className="flex min-w-0 flex-wrap items-center gap-5">
            <ProfileAvatar name={profile.name} url={profile.avatar_url} platform={profile.provider} hero />
            <div className="grid min-w-0 gap-2">
              <h1 className="text-4xl font-medium tracking-tight wrap-anywhere">{profile.name}</h1>
              {profile.channels.length > 0
                ? <ul className="flex flex-wrap gap-2" aria-label="Channels">
                    {profile.channels.map((channel) => {
                      const url = externalUrl(channel.url)
                      const label = channel.handle ?? channel.name ?? channel.channel_id
                      return <li key={channel.id}>
                        <a className="platform-chip" href={url} target="_blank" rel="noreferrer">
                          <PlatformMark platform={channel.provider} size={16} />
                          <span className="wrap-anywhere">{label}</span>
                          <ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        </a>
                      </li>
                    })}
                  </ul>
                : <p className="text-sm text-muted-foreground">No linked channels yet. Add one below to fill in the name and picture.</p>}
              {profile.notes && <p className="max-w-prose text-sm text-muted-foreground wrap-anywhere">{profile.notes}</p>}
            </div>
          </div>
          <div className="grid justify-items-start gap-4 lg:justify-items-end">
            <AvatarEditor profileId={profile.id} customized={profile.has_custom_avatar ?? false} />
            <dl className="recording-figures" aria-label="Streamer figures">
              <div><dt>Recordings</dt><dd><Link className="hover:underline underline-offset-4" to={`/recordings${filter}`}>{profile.recording_count}</Link></dd></div>
              <div className={profile.clip_count > 0 ? 'lead' : undefined}><dt>Clips</dt><dd><Link className="hover:underline underline-offset-4" to={`/review${filter}`}>{profile.clip_count}</Link></dd></div>
              <div><dt>Watches</dt><dd>{profile.watch_count}</dd></div>
            </dl>
          </div>
        </header>

        <section className="grid gap-3" aria-labelledby="streamer-recordings">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="streamer-recordings" className="text-lg font-medium">Recordings</h2>
            <div className="flex gap-4 text-sm">
              <Link className="text-muted-foreground hover:text-ink" to={`/jobs${filter}`}>Clip jobs</Link>
              {profile.recording_count > 0 && <Link className="text-muted-foreground hover:text-ink" to={`/recordings${filter}`}>All {profile.recording_count} recordings →</Link>}
            </div>
          </div>
          {profile.recordings.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">No recordings yet. Scan one of their streams from Find moments.</p>}
          {profile.recordings.length > 0 && <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Recent recordings">
            {profile.recordings.slice(0, recentRecordingsShown).map((scan) => {
              const platform = platformOf(scan.url)
              return <li key={scan.id}>
                <Link className="recording-card" to={`/recordings/${encodeURIComponent(scan.id)}`}>
                  <span className="relative block">
                    <RecordingThumbnail src={recordingThumbnail(scan)} />
                    {platform && <span className="recording-card-mark"><PlatformMark platform={platform} size={18} /></span>}
                  </span>
                  <span className="grid gap-1 px-1">
                    <strong className="font-medium wrap-anywhere">{scan.name || scan.creator || scan.url}</strong>
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="status-dot" data-tone={recordingTones[scan.state] ?? 'neutral'} aria-hidden="true" />
                      {recordingStates[scan.state] ?? sentence(scan.state)} · {dateLabel(scan.created_at)}
                    </span>
                  </span>
                </Link>
              </li>
            })}
          </ul>}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <LinkedChannels channels={profile.channels} profileId={profile.id} />
          <ProfileDetails profile={profile} />
        </div>
        {profile.watches.length > 0 && <section className="grid gap-2" aria-labelledby="streamer-watches">
          <h2 id="streamer-watches" className="font-medium">Watches</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
            {profile.watches.map((watch) => <li className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm" key={watch.id}>
              <span className="flex items-center gap-2">
                {(watch.provider === 'youtube' || watch.provider === 'twitch') && <PlatformMark platform={watch.provider} />}
                {watch.channel_id}
              </span>
              <span className="text-muted-foreground">{watch.enabled ? 'Capture on' : 'Capture off'} · {watch.candidate_enabled ? 'Moments on' : 'Moments off'}</span>
            </li>)}
          </ul>
        </section>}
        <MergeForm profile={profile} />
      </>}
    </section>
  )
}
