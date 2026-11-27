import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CommandError, FieldError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { useToast } from '../../shared/use-toast'
import { defaultEditorialModel, settingsQuery, useEditorialModelOptions } from '../settings'
import { importFields, importRecording, secondsToMilliseconds } from './api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

// When the owner already knows the moment, skip the scan: queue one clip job for an exact range of a recording.
export function ImportDialog({ triggerLabel = 'Clip a time range', variant = 'outline', className }: {
  triggerLabel?: string; variant?: 'outline' | 'link'; className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant={variant} type="button" className={className}>{triggerLabel}</Button></DialogTrigger>
      <DialogContent className="border-line-hover bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-medium">Clip a time range</DialogTitle>
          <DialogDescription>Queue one clip from a known moment without scanning the whole recording. Up to 120 seconds.</DialogDescription>
        </DialogHeader>
        <ImportForm done={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ImportForm({ done }: { done: () => void }) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const notify = useToast()
  const identity = useCommandIdentity('import')
  const settingsRead = useQuery(settingsQuery)
  const settings = settingsRead.data
  const configuredModel = settings?.operational.default_model ?? defaultEditorialModel
  const models = useEditorialModelOptions(configuredModel, settings?.editorial_models)
  const [selection, setSelection] = useState<string | null>(null)
  const selectedModel = selection === null ? models.preferredModel : models.available(selection) ? selection : ''
  // With the AI editor off, the clip renders as picked, so there is no model to choose; the default is still sent.
  const editorOff = settings?.operational.editorial_enabled === false
  const submissionModel = selectedModel || (editorOff ? configuredModel : '')
  const [validation, setValidation] = useState('')
  const submission = useMutation({
    mutationFn: async (payload: Parameters<typeof importRecording>[0]) => importRecording(payload, await identity.keyFor(payload)),
    onSuccess: (run) => {
      identity.confirmed()
      notify({ text: 'Clip job queued for the chosen range', tone: 'info' })
      void cache.invalidateQueries({ queryKey: ['runs'] })
      done()
      void navigate(`/runs/${encodeURIComponent(run.id)}`)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.isPending || !submissionModel) return
    const fields = new FormData(event.currentTarget)
    const result = importFields.safeParse({
      url: String(fields.get('url')).trim(),
      model: submissionModel,
      start_ms: secondsToMilliseconds(fields.get('start')),
      end_ms: secondsToMilliseconds(fields.get('end')),
    })
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    submission.mutate(result.data)
  }

  return (
    <form className="grid gap-4" onSubmit={submit} aria-label="Clip a time range">
      <label className="grid gap-1 text-sm">Recording link<Input type="url" name="url" required placeholder="https://www.youtube.com/watch?v=…" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Start (seconds)<Input name="start" type="number" min="0" step="0.001" placeholder="0" /></label>
        <label className="grid gap-1 text-sm">End (seconds)<Input name="end" type="number" min="0" step="0.001" placeholder="Automatic" /></label>
      </div>
      <label className="grid gap-1 text-sm" title={editorOff ? 'Turn the AI editor on in Settings to choose a model' : undefined}>Editorial model<Select value={editorOff ? '' : selectedModel} onChange={setSelection}
        disabled={editorOff || !models.editorOptions.length} options={models.editorOptions} placeholder={editorOff ? 'AI editor off' : models.placeholder} className="mt-0" /></label>
      <p className="text-sm text-muted-foreground">A blank end uses up to 120 seconds from the start.</p>
      <FieldError message={validation} />
      <ReadNotice query={settingsRead} what="clip defaults" />
      <ReadNotice query={models.status} what="AI editor models" />
      <CommandError error={submission.error} />
      <Button className="justify-self-start" type="submit" disabled={submission.isPending || !submissionModel}>{submission.isPending ? 'Queueing…' : 'Queue clip'}</Button>
    </form>
  )
}
