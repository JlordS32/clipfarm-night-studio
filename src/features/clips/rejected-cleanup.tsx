import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Archive } from 'lucide-react'
import { useToast } from '../../shared/use-toast'
import { archiveRejected } from '../storage'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// Clears the Rejected tab in one go: every rejected clip moves to the archive, where it can still be restored.
export function RejectedCleanup() {
  const [open, setOpen] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const cleanup = useMutation({
    mutationFn: archiveRejected,
    onSuccess: ({ archived }) => {
      setOpen(false)
      notify({ text: `Moved ${archived.length} rejected ${archived.length === 1 ? 'clip' : 'clips'} to the archive`, to: '/archive', linkText: 'Open archive' })
    },
    meta: { silentErrors: true },
    onError: () => notify({ tone: 'error', text: 'Couldn’t move the rejected clips. Try again.' }),
    onSettled: () => Promise.all(['clips', 'storage', 'streamers', 'activity'].map((key) => cache.invalidateQueries({ queryKey: [key] }))),
  })
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 text-sm">
    <span className="text-muted-foreground">Done with these? Move every rejected clip to the archive in one go.</span>
    <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Archive aria-hidden="true" />Archive all rejected</Button>
    <Dialog open={open} onOpenChange={(next) => { if (!cleanup.isPending) setOpen(next) }}>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Archive all rejected clips?</DialogTitle>
          <DialogDescription>Every rejected clip, including ones not loaded on this page, moves to the archive with its files. Restore any of them there, or delete them for good to free space.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button" disabled={cleanup.isPending}>Keep them</Button></DialogClose>
          <Button type="button" disabled={cleanup.isPending} onClick={() => cleanup.mutate()}>{cleanup.isPending ? 'Moving…' : 'Archive all rejected'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
