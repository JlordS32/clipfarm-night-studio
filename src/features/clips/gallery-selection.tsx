import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '../../shared/use-toast'
import { archiveClips } from '../storage'
import { BulkPublishDialog } from '../publishing'
import type { GallerySelection } from './use-gallery-selection'

export function GallerySelectionBar({ selection, shownCount, publishedCount = 0 }: { selection: GallerySelection; shownCount: number; publishedCount?: number }) {
  const [confirming, setConfirming] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const count = selection.chosen.length
  const clipsLabel = (amount: number) => `${amount} ${amount === 1 ? 'clip' : 'clips'}`
  const removal = useMutation({
    mutationFn: (ids: string[]) => archiveClips(ids),
    onSuccess: ({ archived }, ids) => {
      setConfirming(false)
      if (archived.length) notify({ text: `Moved ${clipsLabel(archived.length)} to the archive`, to: '/archive', linkText: 'Open archive' })
      const left = ids.filter((id) => !archived.includes(id))
      if (left.length) {
        notify({ tone: 'error', text: `Couldn’t archive ${clipsLabel(left.length)}. They may still be rendering. They’re still selected.` })
        selection.keep(left)
      } else selection.stop()
    },
    meta: { silentErrors: true },
    onError: () => notify({ tone: 'error', text: 'Couldn’t move those clips to the archive. Try again.' }),
    onSettled: () => Promise.all(['storage', 'clips', 'runs', 'scans', 'activity', 'quality', 'streamers', 'publishing'].map((key) =>
      cache.invalidateQueries({ queryKey: [key] }))),
  })

  if (!selection.selecting) return null
  return <div className="gallery-selection-bar" role="toolbar" aria-label="Selected clips">
    <Button type="button" variant="ghost" size="icon-sm" aria-label="Stop selecting" title="Stop selecting (Esc)" onClick={selection.stop}>
      <X aria-hidden="true" />
    </Button>
    <span role="status" className="gallery-selection-count">{count ? `${clipsLabel(count)} selected` : 'Select clips'}</span>
    <div className="ml-auto flex flex-wrap items-center gap-2">
      {count < shownCount && <Button type="button" variant="ghost" size="sm" onClick={selection.selectAll}>Select all {shownCount} shown</Button>}
      {count > 0 && <Button type="button" variant="ghost" size="sm" onClick={selection.clear}>Clear</Button>}
      <Button type="button" variant="outline" size="sm" disabled={count === 0} onClick={() => setPublishing(true)}>
        <Upload aria-hidden="true" />Publish
      </Button>
      <Button type="button" variant="outline" size="sm" className="text-destructive hover:border-destructive/60 hover:text-destructive" disabled={count === 0}
        onClick={() => setConfirming(true)}><Trash2 aria-hidden="true" />Delete{count ? ` ${clipsLabel(count)}` : ''}</Button>
    </div>

    {publishing && <BulkPublishDialog runIds={selection.chosen} open={publishing} setOpen={setPublishing} onPublished={selection.stop} />}
    <Dialog open={confirming} onOpenChange={(open) => { if (!removal.isPending) setConfirming(open) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Delete {clipsLabel(count)}?</DialogTitle>
          <DialogDescription>
            Moves {count === 1 ? 'this clip' : 'these clips'} to the archive, with their files. Restore them from Archive, or delete them for good there to free space.
            {publishedCount > 0 && <> {publishedCount === count ? (count === 1 ? 'It is' : 'They are') : `${publishedCount} of them ${publishedCount === 1 ? 'is' : 'are'}`} already published and stay where they were posted; delete {publishedCount === 1 ? 'it' : 'them'} there if you want {publishedCount === 1 ? 'it' : 'them'} gone.</>}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={removal.isPending}>Keep them</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85" disabled={removal.isPending}
            onClick={() => removal.mutate(selection.chosen)}>
            {removal.isPending ? 'Moving…' : `Move ${clipsLabel(count)} to the archive`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
