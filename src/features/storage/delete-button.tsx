import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ellipsis, Trash2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { useToast } from '../../shared/use-toast'
import { byteLabel, deleteItem, type DeletableKind, type Deletion } from './api'
import { archiveClips } from './archive-api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

const conflict = 409
const kindNames: Record<DeletableKind, string> = { clip: 'clip', job: 'clip job', recording: 'recording' }

function outcome(name: string, result: Deletion) {
  const freed = result.reclaimed_bytes > 0 ? ` and freed ${byteLabel(result.reclaimed_bytes)}` : ''
  const deferred = result.deferred_artifacts > 0 ? ' Some files are still in use, so their space isn’t freed yet.' : ''
  return `Deleted ${name}${freed}.${deferred}`
}

// Deletion names exactly what goes before anything is sent, then says what space came back and what is deferred.
export function DeleteButton({ kind, id, name, consequence, onDeleted, size = 'default', menuLabel }: {
  kind: DeletableKind; id: string; name: string; consequence: string; onDeleted?: () => void; size?: 'default' | 'sm'; menuLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const openingFromMenu = useRef(false)
  const cache = useQueryClient()
  const notify = useToast()
  // A clip goes to the archive first; jobs and recordings are deleted at once.
  const archives = kind === 'clip'
  const removal = useMutation({
    mutationFn: async (): Promise<Deletion | null> => {
      if (!archives) return deleteItem(kind, id)
      await archiveClips([id])
      return null
    },
    onSuccess: (result) => {
      setOpen(false)
      if (result) notify({ text: outcome(name, result), tone: result.deferred_artifacts > 0 ? 'info' : 'success' })
      else notify({ text: `Moved ${name} to the archive`, to: '/archive', linkText: 'Open archive' })
      onDeleted?.()
    },
    meta: { silentErrors: true },
    onError: (error) => notify({
      tone: 'error',
      text: error instanceof ApiError && error.status === conflict
        ? `${name} is still being worked on. Cancel it or let it finish, then delete it.`
        : `Couldn’t delete ${name}. ${apiErrorMessage(error)}`,
    }),
    onSettled: () => Promise.all(['storage', 'clips', 'runs', 'scans', 'activity', 'quality', 'streamers', 'publishing'].map(key =>
      cache.invalidateQueries({ queryKey: [key] }))),
  })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {menuLabel ? <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button ref={menuTrigger} type="button" variant="outline" size="icon-sm" aria-label={menuLabel}>
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={4}
            className="z-50 rounded-md border border-line-hover bg-popover p-1 text-popover-foreground"
            onCloseAutoFocus={(event) => {
              if (openingFromMenu.current) event.preventDefault()
              openingFromMenu.current = false
            }}>
            <DropdownMenu.Item className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm text-destructive outline-none data-highlighted:bg-accent"
              onSelect={() => { openingFromMenu.current = true; setOpen(true) }}>
              <Trash2 className="size-4" aria-hidden="true" />Delete {kindNames[kind]}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root> : <DialogTrigger asChild>
        <Button variant="outline" size={size} type="button" className="text-destructive hover:border-destructive/60">
          <Trash2 aria-hidden="true" />Delete {kindNames[kind]}
        </Button>
      </DialogTrigger>}
      <DialogContent className="border-line-hover bg-popover sm:max-w-md" onCloseAutoFocus={(event) => {
        if (!menuTrigger.current) return
        event.preventDefault()
        menuTrigger.current.focus()
      }}>
        <DialogHeader>
          <DialogTitle className="font-medium">Delete {name}?</DialogTitle>
          <DialogDescription>{consequence}{archives ? '' : ' This cannot be undone.'}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" type="button">Keep it</Button></DialogClose>
          <Button type="button" className="bg-destructive text-primary-foreground hover:bg-destructive/85" disabled={removal.isPending} onClick={() => removal.mutate()}>
            {removal.isPending ? (archives ? 'Moving…' : 'Deleting…') : archives ? 'Move to archive' : `Delete ${kindNames[kind]}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
