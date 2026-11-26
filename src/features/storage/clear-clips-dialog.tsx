import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ApiError } from '../../shared/api'
import { CommandError, QueryError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { byteLabel, clearClips, clipClearPreviewQuery } from './api'

const ranges = [
  { value: 'today', label: 'Today', days: 1 },
  { value: 'week', label: 'Last 7 days', days: 7 },
  { value: 'fortnight', label: 'Last 14 days', days: 14 },
  { value: 'month', label: 'Last 30 days', days: 30 },
  { value: 'all', label: 'All time', days: null },
]

function rangeStart(anchor: Date, days: number | null) {
  if (days === null) return null
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - days + 1).toISOString()
}

function clipCount(count: number) {
  return `${count} clip${count === 1 ? '' : 's'}`
}

export function ClearClipsDialog() {
  const cache = useQueryClient()
  const notify = useToast()
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState(ranges[0])
  const [anchor, setAnchor] = useState(() => new Date())
  const renderedFrom = rangeStart(anchor, range.days)
  const preview = useQuery({ ...clipClearPreviewQuery(renderedFrom), enabled: open })
  const removal = useMutation({
    mutationFn: ({ start, selection }: { start: typeof renderedFrom; selection: NonNullable<typeof preview.data> }) =>
      clearClips(start, selection),
    meta: { silentErrors: true },
    onSuccess: (result) => {
      setOpen(false)
      const freed = result.reclaimed_bytes ? ` Freed ${byteLabel(result.reclaimed_bytes)}.` : ''
      const deferred = result.deferred_artifacts ? ' Some files are still in use, so their space isn’t freed yet.' : ''
      notify({ text: `Cleared ${clipCount(result.deleted_clips)}.${freed}${deferred}`, tone: 'success' })
      void Promise.all(['storage', 'clips', 'clip-edits', 'clip-card', 'runs', 'scans', 'activity', 'quality', 'analytics']
        .map(key => cache.invalidateQueries({ queryKey: [key] })))
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void preview.refetch()
    },
  })

  function changeOpen(next: boolean) {
    if (removal.isPending) return
    if (next) {
      setAnchor(new Date())
      setRange(ranges[0])
      removal.reset()
    }
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" type="button" className="text-destructive hover:border-destructive/60">
          <Trash2 aria-hidden="true" />Clear clips…
        </Button>
      </DialogTrigger>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md" showCloseButton={!removal.isPending}>
        <DialogHeader>
          <DialogTitle className="font-medium">Clear clips</DialogTitle>
          <DialogDescription>Permanently removes rendered clips by their latest render date. Dates use your local time zone.</DialogDescription>
        </DialogHeader>
        <label className="grid gap-1 text-sm">Date range
          <Select value={range.value} options={ranges} disabled={removal.isPending} onChange={(value) => {
            const next = ranges.find(item => item.value === value)
            if (next) {
              setRange(next)
              removal.reset()
            }
          }} />
        </label>
        {preview.isFetching ? <p role="status" className="text-sm text-muted-foreground">Checking matching clips…</p>
          : preview.data && !preview.isError && <p className="text-sm text-muted-foreground" role="status">
            {preview.data.clips ? `${clipCount(preview.data.clips)} will be removed.` : 'No clips to clear in this range.'}
            {preview.data.skipped_clips > 0 && ` Skipping ${clipCount(preview.data.skipped_clips)} with work in progress.`}
          </p>}
        <QueryError query={preview} what="matching clips" />
        <CommandError error={removal.error} />
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={removal.isPending}>Cancel</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85"
            disabled={!preview.data?.clips || preview.isFetching || preview.isError || removal.isPending}
            onClick={() => {
              if (preview.data) removal.mutate({ start: renderedFrom, selection: preview.data })
            }}>
            {removal.isPending ? 'Clearing…' : preview.data?.clips ? `Clear ${clipCount(preview.data.clips)}` : 'Clear clips'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
