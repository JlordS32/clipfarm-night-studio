import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CommandError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { recoverPass, type PassAction } from './api'

const noteLimit = 1000

export function PassActions({ runId, passJobId }: { runId: string; passJobId: number }) {
  const cache = useQueryClient()
  const notify = useToast()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const command = useMutation({
    mutationFn: ({ action, note }: { action: PassAction; note?: string }) => recoverPass(runId, passJobId, action, note),
    meta: { silentErrors: true },
    onSuccess: (_, { action }) => {
      setOpen(false)
      notify({ text: action === 'make_clip' ? 'Clip queued for Review' : 'Second look queued', tone: 'info' })
      return Promise.all([
        cache.invalidateQueries({ queryKey: ['runs'] }),
        cache.invalidateQueries({ queryKey: ['clips'] }),
      ])
    },
  })

  return <div className="grid gap-2">
    <div className="flex flex-wrap gap-2">
      <Button type="button" disabled={command.isPending} onClick={() => command.mutate({ action: 'make_clip' })}>
        Make clip anyway
      </Button>
      <Dialog open={open} onOpenChange={(next) => {
        if (command.isPending) return
        command.reset()
        setOpen(next)
      }}>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" disabled={command.isPending}>Ask the editor again</Button>
        </DialogTrigger>
        <DialogContent className="border-line-hover bg-popover">
          <DialogHeader>
            <DialogTitle>Ask the editor again</DialogTitle>
            <DialogDescription>Your note goes with the same moment. This uses one editor call.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            if (note.trim()) command.mutate({ action: 'ask_again', note: note.trim() })
          }}>
            <label className="grid gap-1.5 text-sm font-medium">
              Note for the editor
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={noteLimit} required
                placeholder="The joke at 0:42 is the clip" />
            </label>
            <CommandError error={command.error} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={command.isPending} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={command.isPending || !note.trim()}>{command.isPending ? 'Queuing…' : 'Ask again'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
    <p className="text-xs text-muted-foreground">Making the clip uses the recorded moment as found and sends it to Review, with no editor call.</p>
    {!open && command.variables?.action === 'make_clip' && <CommandError error={command.error} />}
  </div>
}
