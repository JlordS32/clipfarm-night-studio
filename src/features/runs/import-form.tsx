import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CommandError } from '../../shared/feedback'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { importFields, importRecording, secondsToMilliseconds } from './api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ImportForm() {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const identity = useCommandIdentity('import')
  const [validation, setValidation] = useState('')
  const submission = useMutation({
    mutationFn: async (payload: Parameters<typeof importRecording>[0]) => importRecording(payload, await identity.keyFor(payload)),
    onSuccess: (run) => {
      identity.confirmed()
      void cache.invalidateQueries({ queryKey: ['runs'] })
      void navigate(`/runs/${encodeURIComponent(run.id)}`)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.isPending) return
    const fields = new FormData(event.currentTarget)
    const result = importFields.safeParse({
      url: String(fields.get('url')).trim(),
      model: fields.get('model'),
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
    <form className="panel mt-5 grid gap-3" onSubmit={submit}>
      <h2 className="font-medium">Clip a known range</h2>
      <label>Recording URL<Input className="mt-1" type="url" name="url" required placeholder="https://www.youtube.com/watch?v=…" /></label>
      <label>Model<Input className="mt-1" name="model" maxLength={100} required /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Start in seconds<Input className="mt-1" name="start" type="number" min="0" step="0.001" placeholder="0" /></label>
        <label>End in seconds<Input className="mt-1" name="end" type="number" min="0" step="0.001" placeholder="Automatic" /></label>
      </div>
      <p className="text-sm text-muted-foreground">Choose up to 120 seconds. A blank end uses the available recording, up to 120 seconds from the start.</p>
      {validation && <p className="text-destructive" role="alert">{validation}</p>}
      <CommandError error={submission.error} />
      <Button className="justify-self-start" type="submit" disabled={submission.isPending}>{submission.isPending ? 'Submitting…' : 'Queue clip'}</Button>
    </form>
  )
}
