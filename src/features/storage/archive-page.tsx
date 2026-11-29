import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { RotateCcw, Trash2 } from 'lucide-react'
import { QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { byteLabel } from './api'
import { archiveQuery, restoreClips } from './archive-api'
import { deleteEach } from './bulk-delete'

const clips = (count: number) => `${count} ${count === 1 ? 'clip' : 'clips'}`
const refreshKeys = ['clips', 'storage', 'runs', 'scans', 'activity', 'quality', 'streamers', 'publishing']

// Deleted clips, kept with their files until the owner restores them or deletes them for good.
export function ArchivePage() {
  const query = useQuery(archiveQuery)
  const [chosen, setChosen] = useState<Set<string>>(() => new Set())
  const [purging, setPurging] = useState<string[] | null>(null)
  const [done, setDone] = useState(0)
  const cache = useQueryClient()
  const notify = useToast()
  const archived = query.data ?? []
  const selected = archived.filter((clip) => chosen.has(clip.run_id)).map((clip) => clip.run_id)
  const totalBytes = archived.reduce((sum, clip) => sum + (clip.size_bytes ?? 0), 0)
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

  return <section className="grid gap-4" aria-labelledby="archive-heading">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 id="archive-heading" className="text-3xl">Archive</h1>
        <p className="mt-1 text-muted-foreground">Deleted clips wait here with their files. Restore them, or delete them for good to free space.</p>
      </div>
      {archived.length > 0 && <Button type="button" variant="outline" className="text-destructive hover:border-destructive/60"
        onClick={() => setPurging(archived.map((clip) => clip.run_id))}><Trash2 aria-hidden="true" />Empty archive</Button>}
    </div>
    <QueryError query={query} what="the archive" />
    {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading the archive…</p>}
    {query.isSuccess && archived.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">
      The archive is empty. Clips you delete from Review or the gallery appear here.
    </p>}
    {archived.length > 0 && <>
      <div className="archive-toolbar" role="toolbar" aria-label="Archived clips">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={selected.length === archived.length ? true : selected.length ? 'indeterminate' : false}
            onCheckedChange={(checked) => setChosen(checked === true ? new Set(archived.map((clip) => clip.run_id)) : new Set())} />
          <span role="status">{selected.length ? `${clips(selected.length)} selected` : `${clips(archived.length)} · ${byteLabel(totalBytes)}`}</span>
        </label>
        {selected.length > 0 && <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(selected)}>
            <RotateCcw aria-hidden="true" />Restore {clips(selected.length)}</Button>
          <Button type="button" variant="outline" size="sm" className="text-destructive hover:border-destructive/60"
            onClick={() => setPurging(selected)}><Trash2 aria-hidden="true" />Delete for good</Button>
        </div>}
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line" aria-label="Archived clips">
        {archived.map((clip) => <li key={clip.run_id} className="archive-row">
          <Checkbox checked={chosen.has(clip.run_id)} aria-label={`Select ${clip.title || 'clip'}`}
            onCheckedChange={(checked) => toggle(clip.run_id, checked === true)} />
          <div className="min-w-0">
            <Link className="block truncate font-medium hover:underline" to={`/clips/${encodeURIComponent(clip.run_id)}`}>{clip.title || 'Untitled clip'}</Link>
            <p className="text-xs text-muted-foreground tabular-nums">Archived {dateLabel(clip.archived_at)}{clip.size_bytes ? ` · ${byteLabel(clip.size_bytes)}` : ''}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" disabled={restore.isPending} onClick={() => restore.mutate([clip.run_id])}>Restore</Button>
        </li>)}
      </ul>
    </>}
    <Dialog open={purging !== null} onOpenChange={(open) => { if (!open && !purge.isPending) setPurging(null) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Delete {clips(purging?.length ?? 0)} for good?</DialogTitle>
          <DialogDescription>Their rendered files are removed to free space, and they can’t be restored. Their sources and clip job history stay. Clips already on YouTube stay there.</DialogDescription>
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
