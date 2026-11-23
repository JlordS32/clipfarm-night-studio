import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { QueryError, CommandError } from '../../shared/feedback'
import { dateLabel, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  maximumNameLength, maximumNotesLength, mergeStreamers, profileQueryParam, streamerQuery, streamersQuery,
  updateStreamer, type StreamerDetail, type StreamerSummary,
} from './api'
import { LinkedChannels } from './linked-channels'
import { AvatarEditor, ProfileAvatar } from './profile-avatar'

function countLabel(count: number, singular: string) {
  return `${count} ${count === 1 ? singular : `${singular}s`}`
}

function channelLine(profile: StreamerSummary) {
  const provider = profile.provider === 'youtube' ? 'YouTube' : profile.provider === 'twitch' ? 'Twitch' : null
  const channel = [profile.handle ?? profile.channel_id, provider].filter(Boolean).join(' · ')
  const additional = (profile.channel_count ?? 0) - 1
  if (!channel) return 'No linked channels'
  return additional > 0 ? `${channel} · +${additional} more` : channel
}

export function StreamersPage() {
  const query = useQuery(streamersQuery)
  const streamers = query.data ?? []
  return (
    <section className="grid gap-5">
      <div>
        <h1 className="text-3xl font-medium tracking-tight">Streamers</h1>
        <p className="mt-1 text-muted-foreground">Profiles are created from watches and recordings. Filter recordings, clips and clip jobs by the one you are working on.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading streamers…</p>}
      <QueryError query={query} what="streamers" />
      {query.isSuccess && streamers.length === 0 && <p className="text-muted-foreground">No streamers yet. Watch a channel or scan a recording to create one.</p>}
      {streamers.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line bg-panel" aria-label="Streamers">
        {streamers.map((streamer) => <li key={streamer.id}>
          <Link className="grid gap-1 p-4 hover:bg-ground sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6" to={`/streamers/${encodeURIComponent(streamer.id)}`}>
            <span className="flex min-w-0 items-center gap-3">
              <ProfileAvatar name={streamer.name} url={streamer.avatar_url} />
              <span className="min-w-0">
                <strong className="block font-medium wrap-anywhere">{streamer.name}</strong>
                <small className="text-sm text-muted-foreground wrap-anywhere">{channelLine(streamer)}</small>
              </span>
            </span>
            <span className="text-sm text-muted-foreground max-sm:pl-13">
              {countLabel(streamer.recording_count, 'recording')} · {countLabel(streamer.clip_count, 'clip')} · {countLabel(streamer.watch_count, 'watch')}
            </span>
          </Link>
        </li>)}
      </ul>}
    </section>
  )
}

function ProfileIdentity({ profile }: { profile: StreamerDetail }) {
  const cache = useQueryClient()
  const notify = useToast()
  const rename = useMutation({
    mutationFn: (name: string) => updateStreamer(profile.id, { name }),
    onSuccess: () => {
      notify({ text: 'Streamer renamed' })
      void cache.invalidateQueries({ queryKey: ['streamers'] })
    },
  })
  const notes = useMutation({
    mutationFn: (value: string | null) => updateStreamer(profile.id, { notes: value }),
    onSuccess: () => {
      notify({ text: 'Notes saved' })
      void cache.invalidateQueries({ queryKey: ['streamers'] })
    },
  })
  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-2" aria-label="Rename streamer" onSubmit={(event) => {
        event.preventDefault()
        const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
        if (name) rename.mutate(name)
      }}>
        <div className="grid min-w-0 flex-1 gap-1">
          <label className="text-sm text-muted-foreground" htmlFor="streamer-name">Display name</label>
          <Input id="streamer-name" name="name" defaultValue={profile.name} maxLength={maximumNameLength} required />
        </div>
        <Button type="submit" disabled={rename.isPending}>{rename.isPending ? 'Saving…' : 'Save name'}</Button>
      </form>
      <CommandError error={rename.error} />
      <form className="grid gap-2" aria-label="Streamer notes" onSubmit={(event) => {
        event.preventDefault()
        const value = String(new FormData(event.currentTarget).get('notes') ?? '').trim()
        notes.mutate(value || null)
      }}>
        <label className="text-sm text-muted-foreground" htmlFor="streamer-notes">Notes</label>
        <Textarea id="streamer-notes" name="notes" defaultValue={profile.notes ?? ''} maxLength={maximumNotesLength} rows={3}
          placeholder="Optional notes. These are not instructions for the editor." />
        <Button className="justify-self-start" type="submit" disabled={notes.isPending}>{notes.isPending ? 'Saving…' : 'Save notes'}</Button>
      </form>
      <CommandError error={notes.error} />
    </div>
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
    <form className="grid gap-2 rounded-lg border border-line p-4" aria-label="Merge streamer" onSubmit={(event) => {
      event.preventDefault()
      if (chosen) merge.mutate(chosen)
    }}>
      <h2 className="font-medium">Merge into another streamer</h2>
      <p className="text-sm text-muted-foreground">Moves this streamer’s channels, recordings, clips and watches onto the selected profile, then deletes this one.</p>
      <Select aria-label="Streamer to keep" options={[{ value: '', label: 'Choose a streamer' }, ...options]}
        value={chosen} onChange={setChosen} disabled={merge.isPending} />
      <Button className="justify-self-start" variant="outline" type="submit"
        disabled={merge.isPending || !options.some((option) => option.value === chosen)}>
        {merge.isPending ? 'Merging…' : 'Merge'}
      </Button>
      <CommandError error={merge.error} />
    </form>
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
      {query.isPending && <p role="status" className="text-muted-foreground">Loading streamer…</p>}
      <QueryError query={query} what="this streamer" />
      {profile && <>
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar name={profile.name} url={profile.avatar_url} large />
            <div className="min-w-0">
              <h1 className="text-3xl font-medium tracking-tight wrap-anywhere">{profile.name}</h1>
              <p className="text-sm text-muted-foreground wrap-anywhere">{channelLine(profile)}</p>
            </div>
          </div>
          <AvatarEditor profileId={profile.id} customized={profile.has_custom_avatar ?? false} />
        </header>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="text-muted-foreground underline-offset-4 hover:text-ink hover:underline" to={`/recordings${filter}`}>
            {countLabel(profile.recording_count, 'recording')}
          </Link>
          <Link className="text-muted-foreground underline-offset-4 hover:text-ink hover:underline" to={`/clips${filter}`}>
            {countLabel(profile.clip_count, 'clip')}
          </Link>
          <Link className="text-muted-foreground underline-offset-4 hover:text-ink hover:underline" to={`/jobs${filter}`}>
            Clip jobs
          </Link>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <LinkedChannels channels={profile.channels} profileId={profile.id} />
          <ProfileIdentity profile={profile} />
        </div>
        {profile.watches.length > 0 && <section className="grid gap-2">
          <h2 className="font-medium">Watches</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
            {profile.watches.map((watch) => <li className="flex flex-wrap justify-between gap-3 p-3 text-sm" key={watch.id}>
              <span>{watch.channel_id} · {sentence(watch.provider)}</span>
              <span className="text-muted-foreground">{watch.enabled ? 'Capture on' : 'Capture off'} · {watch.candidate_enabled ? 'Moments on' : 'Moments off'}</span>
            </li>)}
          </ul>
        </section>}
        <section className="grid gap-2">
          <h2 className="font-medium">Recent recordings</h2>
          {profile.recordings.length === 0 && <p className="text-muted-foreground">No recordings linked yet.</p>}
          {profile.recordings.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
            {profile.recordings.map((scan) => <li key={scan.id}>
              <Link className="flex flex-wrap items-baseline justify-between gap-3 p-3" to={`/recordings/${encodeURIComponent(scan.id)}`}>
                <span className="font-medium wrap-anywhere">{scan.name || scan.creator || scan.url}</span>
                <span className="text-sm text-muted-foreground">{sentence(scan.state)} · {dateLabel(scan.created_at)}</span>
              </Link>
            </li>)}
          </ul>}
        </section>
        <MergeForm profile={profile} />
      </>}
    </section>
  )
}
