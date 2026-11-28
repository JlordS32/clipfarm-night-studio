import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { CommandError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { settingsQuery, useEditorialModelOptions } from '../settings'

export function RescanDialog({ model, disabled, pending, error, onOpen, onRescan }: {
  model: string; disabled: boolean; pending: boolean; error: Error | null
  onOpen: () => void; onRescan: (model?: string) => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [selection, setSelection] = useState<string | null>(null)
  const settingsRead = useQuery({ ...settingsQuery, enabled: open })
  const settings = settingsRead.data
  // The choices follow the editor chosen in Settings, not the one this recording was first scanned with.
  const models = useEditorialModelOptions(settings?.operational.default_model ?? model, settings?.editorial_models, open)
  const requestedModel = selection ?? model
  const selectedModel = models.available(requestedModel) ? requestedModel : ''
  const canSubmit = !disabled && !pending && (selection === null || !!selectedModel)
  const editorOff = settings?.operational.editorial_enabled === false
  const placeholder = editorOff ? 'AI editor off' : selection === null ? 'Keep current model' : models.placeholder

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    void onRescan(selectedModel && selectedModel !== model ? selectedModel : undefined)
      .then(() => setOpen(false), () => { /* The mutation error is shown in the dialog. */ })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (pending) return
      if (next) {
        setSelection(null)
        onOpen()
      }
      setOpen(next)
    }}>
      <DialogTrigger asChild>
        <Button size="sm" type="button" disabled={disabled}><RotateCw aria-hidden="true" />Rescan</Button>
      </DialogTrigger>
      <DialogContent className="border-line-hover bg-popover sm:max-w-md" showCloseButton={!pending}>
        <form className="grid gap-4" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle className="font-medium">Rescan recording</DialogTitle>
            <DialogDescription>{editorOff ? 'Rank this recording again. The AI editor is off, so new picks render as picked.'
              : 'Rank this recording again and choose the editorial model for clips from new picks.'}</DialogDescription>
          </DialogHeader>
          <label className="grid gap-1 text-sm" title={editorOff ? 'Turn the AI editor on in Settings to choose a model' : undefined}>Editorial model
            <Select value={editorOff ? '' : selectedModel} onChange={setSelection} options={models.editorOptions}
              disabled={editorOff || pending} placeholder={placeholder} className="mt-0" />
          </label>
          <CommandError error={error} />
          <ReadNotice query={settingsRead} what="AI editor models" />
          <ReadNotice query={models.status} what="AI editor status" />
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button" disabled={pending}>Cancel</Button></DialogClose>
            <Button type="submit" disabled={!canSubmit}>{pending ? 'Queuing…' : 'Queue rescan'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
