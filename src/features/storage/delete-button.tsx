import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { useToast } from '../../shared/use-toast'
import { byteLabel, deleteItem, type DeletableKind, type Deletion } from './api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

const conflict = 409
const kindNames: Record<DeletableKind, string> = { clip: 'clip', job: 'clip job', recording: 'recording' }

function outcome(name: string, result: Deletion) {
  const freed = result.reclaimed_bytes > 0 ? ` and freed ${byteLabel(result.reclaimed_bytes)}` : ''
  const deferred = result.deferred_artifacts > 0
    ? ` ${result.deferred_artifacts} file${result.deferred_artifacts === 1 ? ' is' : 's are'} still in use; run clipfarm cleanup --apply to free ${result.deferred_artifacts === 1 ? 'it' : 'them'}.`
    : ''
  return `Deleted ${name}${freed}.${deferred}`
}

// Deletion names exactly what goes before anything is sent, then says what space came back and what is deferred.
export function DeleteButton({ kind, id, name, consequence, onDeleted, size = 'default' }: {
  kind: DeletableKind; id: string; name: string; consequence: string; onDeleted?: () => void; size?: 'default' | 'sm'
}) {
  const [open, setOpen] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const removal = useMutation({
    mutationFn: () => deleteItem(kind, id),
    onSuccess: (result) => {
      setOpen(false)
      notify({ text: outcome(name, result), tone: result.deferred_artifacts > 0 ? 'info' : 'success' })
      onDeleted?.()
    },
    meta: { silentErrors: true },
    onError: (error) => notify({
      tone: 'error',
      text: error instanceof ApiError && error.status === conflict
        ? `${name} still has work in progress. Finish or cancel it, then delete again.`
        : `Could not delete ${name}: ${apiErrorMessage(error)}`,
    }),
    onSettled: () => Promise.all(['storage', 'clips', 'runs', 'scans', 'activity', 'quality'].map(key =>
      cache.invalidateQueries({ queryKey: [key] }))),
  })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size={size} type="button" className="text-destructive hover:border-destructive/60">
          <Trash2 aria-hidden="true" />Delete {kindNames[kind]}
        </Button>
      </DialogTrigger>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-medium">Delete {name}?</DialogTitle>
          <DialogDescription>{consequence} This cannot be undone.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button">Keep it</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85" disabled={removal.isPending} onClick={() => removal.mutate()}>
            {removal.isPending ? 'Deleting…' : `Delete ${kindNames[kind]}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
