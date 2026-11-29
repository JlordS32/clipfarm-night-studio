import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Archive, Film, RotateCcw, Trash2 } from 'lucide-react'
import { artifactUrl } from '../../shared/artifact-url'
import { QueryError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { ProfileAvatar, streamersQuery } from '../streamers'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { byteLabel } from './api'
import { archiveQuery, restoreClips, type ArchivedClip } from './archive-api'
import { deleteEach } from './bulk-delete'

const clips = (count: number) => `${count} ${count === 1 ? 'clip' : 'clips'}`
const refreshKeys = ['clips', 'storage', 'runs', 'scans', 'activity', 'quality', 'streamers', 'publishing']
const dayMs = 86_400_000
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const calendarDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const clipLength = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.round(ms / 1_000) % 60).padStart(2, '0')}`

// Groups clips under the day they were archived, so the list reads as a history instead of one long run.
function byArchiveDay(archived: ArchivedClip[]) {
  const today = new Date().setHours(0, 0, 0, 0)
  const groups = new Map<string, ArchivedClip[]>()
  for (const clip of archived) {
    const day = new Date(clip.archived_at).setHours(0, 0, 0, 0)
    const daysAgo = Math.round((today - day) / dayMs)
    const label = capitalised(daysAgo < 2 ? relative.format(-daysAgo, 'day') : calendarDay.format(day))
    groups.set(label, [...(groups.get(label) ?? []), clip])
  }
  return [...groups]
}

function archivedAgo(timestamp: string) {
  const minutes = Math.round((Date.now() - new Date(timestamp).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return relative.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  return hours < 24 ? relative.format(-hours, 'hour') : relative.format(-Math.round(hours / 24), 'day')
}

// Deleted clips, kept with their files until the owner restores them or deletes them for good.
export function ArchivePage() {
  const query = useQuery(archiveQuery)
  const streamers = useQuery(streamersQuery)
  const [chosen, setChosen] = useState<Set<string>>(() => new Set())
  const [purging, setPurging] = useState<string[] | null>(null)
  const [done, setDone] = useState(0)
  const cache = useQueryClient()
  const notify = useToast()
  const archived = query.data ?? []
  const selected = archived.filter((clip) => chosen.has(clip.run_id)).map((clip) => clip.run_id)
  const bytesOf = (ids: string[]) => archived.filter((clip) => ids.includes(clip.run_id)).reduce((sum, clip) => sum + (clip.size_bytes ?? 0), 0)
  const totalBytes = bytesOf(archived.map((clip) => clip.run_id))
  const profiles = new Map((streamers.data ?? []).map((profile) => [profile.id, profile]))
  const refresh = () => Promise.all(refreshKeys.map((key) => cache.invalidateQueries({ queryKey: [key] })))

  const restore = useMutation({
    mutationFn: restoreClips,
    onSuccess: ({ restored }) => {
      notify({ text: `Restored ${clips(restored.length)}`, to: '/review', linkText: 'Open Review' })
      setChosen(new Set())
    },
    meta: { silentErrors: true },
    onError: () => notify({ tone: 'error', text: 'Couldn’t restore those clips. Try again.' }),
    onSettled: refresh,
  })
  const purge = useMutation({
    mutationFn: (ids: string[]) => { setDone(0); return deleteEach('clip', ids, setDone) },
    onSuccess: (result) => {
      setPurging(null)
      setChosen(new Set())
      const freed = result.reclaimedBytes > 0 ? ` and freed ${byteLabel(result.reclaimedBytes)}` : ''
      if (result.deleted.length) notify({ text: `Deleted ${clips(result.deleted.length)} for good${freed}.` })
      if (result.failed.length) notify({ tone: 'error', text: `Couldn’t delete ${clips(result.failed.length)}. ${result.failed[0].reason}` })
    },
    onSettled: refresh,
  })

  function toggle(runId: string, on: boolean) {
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(runId)
      else next.delete(runId)
      return next
    })
  }

  return <section className="archive-page" aria-labelledby="archive-heading">
    <header className="archive-header">
      <div className="min-w-0">
        <h1 id="archive-heading" className="text-3xl">Archive</h1>
        <p className="mt-1 text-muted-foreground">Deleted clips keep their files here until you restore them or delete them for good.</p>
      </div>
      {archived.length > 0 && <div className="archive-space">
        <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground tabular-nums">{byteLabel(totalBytes)}</span> held by {clips(archived.length)}</p>
        <Button type="button" variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setPurging(archived.map((clip) => clip.run_id))}><Trash2 aria-hidden="true" />Empty archive</Button>
      </div>}
    </header>

    <QueryError query={query} what="the archive" />
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading the archive…</p>}
    {query.isSuccess && archived.length === 0 && <div className="archive-empty">
      <Archive className="size-5 text-muted-foreground" aria-hidden="true" />
      <p className="font-medium">The archive is empty</p>
      <p className="text-sm text-muted-foreground">Clips you delete from Review or the gallery wait here before they’re gone for good.</p>
    </div>}

    {archived.length > 0 && <>
      <div className="archive-toolbar" role="toolbar" aria-label="Archive selection" data-active={selected.length > 0 || undefined}>
        <label className="flex items-center gap-3 text-sm">
          <Checkbox checked={selected.length === archived.length ? true : selected.length ? 'indeterminate' : false}
            onCheckedChange={(checked) => setChosen(checked === true ? new Set(archived.map((clip) => clip.run_id)) : new Set())} />
          <span role="status" className={selected.length ? undefined : 'text-muted-foreground'}>
            {selected.length ? `${clips(selected.length)} selected · ${byteLabel(bytesOf(selected))}` : 'Select all'}
          </span>
        </label>
        {selected.length > 0 && <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(selected)}>
            <RotateCcw aria-hidden="true" />Restore</Button>
          <Button type="button" variant="outline" size="sm" className="text-destructive hover:border-destructive/60"
            onClick={() => setPurging(selected)}><Trash2 aria-hidden="true" />Delete for good</Button>
        </div>}
      </div>

      <div className="grid gap-6">
        {byArchiveDay(archived).map(([day, group]) => <section key={day} aria-label={`Archived ${day}`}>
          <h2 className="archive-day">{day}</h2>
          <ul className="archive-list" aria-label="Archived clips">
            {group.map((clip) => {
              const profile = clip.profile_id ? profiles.get(clip.profile_id) : undefined
              const title = clip.title || 'Untitled clip'
              const checked = chosen.has(clip.run_id)
              return <li key={clip.run_id} className="archive-row" data-selected={checked || undefined}>
                <Checkbox checked={checked} aria-label={`Select ${title}`} onCheckedChange={(next) => toggle(clip.run_id, next === true)} />
                <Link to={`/clips/${encodeURIComponent(clip.run_id)}`} className="archive-poster" tabIndex={-1} aria-hidden="true">
                  {clip.artifact_id
                    ? <video src={`${artifactUrl(clip.artifact_id)}#t=0.5`} preload="metadata" muted playsInline />
                    : <Film className="size-4 text-muted-foreground" />}
                </Link>
                <div className="min-w-0">
                  <Link className="block truncate font-medium hover:underline" to={`/clips/${encodeURIComponent(clip.run_id)}`}>{title}</Link>
                  <p className="archive-meta">
                    {profile && <span className="inline-flex min-w-0 items-center gap-2">
                      <ProfileAvatar tiny name={profile.name} url={profile.avatar_url} platform={profile.provider} />
                      <span className="truncate">{profile.name}</span>
                    </span>}
                    {clip.duration_ms ? <span className="tabular-nums">{clipLength(clip.duration_ms)}</span> : null}
                    {clip.size_bytes ? <span className="tabular-nums">{byteLabel(clip.size_bytes)}</span> : null}
                  </p>
                </div>
                <span className="archive-when" title={new Date(clip.archived_at).toLocaleString()}>{archivedAgo(clip.archived_at)}</span>
                <div className="archive-actions">
                  <Button type="button" variant="ghost" size="sm" disabled={restore.isPending} onClick={() => restore.mutate([clip.run_id])}>
                    <RotateCcw aria-hidden="true" />Restore</Button>
                  <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Delete ${title} for good`} onClick={() => setPurging([clip.run_id])}><Trash2 aria-hidden="true" /></Button>
                </div>
              </li>
            })}
          </ul>
        </section>)}
      </div>
    </>}

    <Dialog open={purging !== null} onOpenChange={(open) => { if (!open && !purge.isPending) setPurging(null) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Delete {clips(purging?.length ?? 0)} for good?</DialogTitle>
          <DialogDescription>
            Frees {byteLabel(bytesOf(purging ?? []))}. The rendered files are removed and can’t be restored. Sources and clip job history stay, and anything already on YouTube stays there.
          </DialogDescription>
        </DialogHeader>
        {purge.isPending && <p role="status" className="text-sm text-muted-foreground">Deleting {Math.min(done + 1, purging?.length ?? 0)} of {purging?.length}…</p>}
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={purge.isPending}>Keep them</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85" disabled={purge.isPending}
            onClick={() => purging && purge.mutate(purging)}>{purge.isPending ? 'Deleting…' : 'Delete for good'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
}
