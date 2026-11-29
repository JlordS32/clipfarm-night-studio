import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { CircleAlert } from 'lucide-react'
import { CommandError, FieldError, ReadNotice } from '../../shared/feedback'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { defaultEditorialModel, settingsQuery, useEditorialModelOptions } from '../settings'
import { maximumNameLength, scanFields, startScan } from './api'
import { Select } from '../../shared/select'
import { defaultSourceQuality, readSourceQuality, sourceQualityHint, sourceQualityOptions, type SourceQuality } from '../../shared/source-quality'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// The warning about scanning with the AI editor off is shown once per browser.
const editorOffNoticeKey = 'night-studio:editor-off-scan-notice'

function editorOffNoticeSeen() {
  try {
    return window.localStorage.getItem(editorOffNoticeKey) === 'seen'
  } catch {
    return false
  }
}

function rememberEditorOffNotice() {
  try {
    window.localStorage.setItem(editorOffNoticeKey, 'seen')
  } catch {
    // Without storage the notice simply shows again next time.
  }
}

// `framed` draws the form as its own card; inside a dialog the dialog is the frame, so it lays out as plain fields.
export function ScanForm({ framed = true }: { framed?: boolean }) {
  const settingsRead = useQuery(settingsQuery)
  const { data: settings, isPending: loadingSettings } = settingsRead
  const configuredModel = settings?.operational.default_model ?? defaultEditorialModel
  const models = useEditorialModelOptions(configuredModel, settings?.editorial_models)
  const [selection, setSelection] = useState<string | null>(null)
  const requestedModel = selection ?? models.preferredModel
  const selectedModel = settings && models.available(requestedModel) ? requestedModel : ''
  const modelPlaceholder = settings ? models.placeholder : loadingSettings ? 'Loading default…' : 'Settings unavailable'
  // With the AI editor off, picks render as picked, so there is no model to choose; the default is still sent.
  const editorOff = settings?.operational.editorial_enabled === false
  const submissionModel = selectedModel || (editorOff ? configuredModel : '')
  const cache = useQueryClient()
  const navigate = useNavigate()
  const identity = useCommandIdentity('scan')
  const [validation, setValidation] = useState('')
  const [linkError, setLinkError] = useState('')
  // Follows the Settings default until the owner picks another quality for this recording.
  const [quality, setQuality] = useState<SourceQuality | null>(null)
  const chosenQuality = quality ?? settings?.operational.source_quality ?? defaultSourceQuality
  const link = useRef<HTMLInputElement>(null)
  const [waitingScan, setWaitingScan] = useState<Parameters<typeof startScan>[0]>()
  const notify = useToast()
  const creation = useMutation({
    mutationFn: async (payload: Parameters<typeof startScan>[0]) => startScan(payload, await identity.keyFor(payload)),
    onSuccess: (scan) => {
      identity.confirmed()
      notify({ text: 'Scan queued. Moments appear as the recording is scanned.', tone: 'info' })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void navigate(`/recordings/${encodeURIComponent(scan.id)}`)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creation.isPending || !submissionModel) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const url = String(fields.get('url')).trim()
    // Link problems are shown on the link itself, in the card, instead of the browser's own bubble.
    const problem = url ? undefined : 'Paste a YouTube or Twitch recording link first'
    const result = scanFields.safeParse({ url, model: submissionModel, name: name || undefined, quality: chosenQuality })
    const urlIssue = result.success ? undefined : result.error.issues.find((issue) => issue.path[0] === 'url')
    if (problem || urlIssue) {
      setLinkError(problem ?? 'That link isn’t a public YouTube recording or Twitch VOD')
      setValidation('')
      link.current?.focus()
      return
    }
    setLinkError('')
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    if (editorOff && !editorOffNoticeSeen()) {
      setWaitingScan(result.data)
      return
    }
    creation.mutate(result.data)
  }

  function continueWithoutEditor() {
    rememberEditorOffNotice()
    if (waitingScan) creation.mutate(waitingScan)
    setWaitingScan(undefined)
  }

  return (
    <form className="scan-composer" data-plain={framed ? undefined : true} noValidate onSubmit={submit}>
      <div className="composer-entry">
        <label className="grow min-w-0"><span className="sr-only">Recording link</span><input ref={link} className="w-full" name="url" type="url" required placeholder="Paste a recording link…"
          aria-invalid={linkError ? true : undefined} aria-describedby={linkError ? 'scan-link-error' : undefined}
          onChange={() => { if (linkError) setLinkError('') }} /></label>
        <Button disabled={creation.isPending || !submissionModel}>{creation.isPending ? 'Submitting…' : 'Find moments'} <span aria-hidden="true">→</span></Button>
      </div>
      {linkError && <p id="scan-link-error" role="alert" className="composer-error"><CircleAlert aria-hidden="true" />{linkError}</p>}
      <div className="composer-options"><label title={editorOff ? 'Turn the AI editor on in Settings to choose a model' : undefined}>Editorial model<Select compact value={editorOff ? '' : selectedModel} onChange={setSelection}
        disabled={editorOff || !settings || !models.editorOptions.length} options={models.editorOptions} placeholder={editorOff ? 'AI editor off' : modelPlaceholder} /></label>
      <label title={sourceQualityHint}>Quality<Select compact aria-label="Recording quality" value={String(chosenQuality)}
        options={sourceQualityOptions} onChange={(value) => setQuality(readSourceQuality(value))} /></label>
      <label>Name (optional)<input name="name" maxLength={maximumNameLength} placeholder="Add name" /></label></div>
      <div className="grid gap-2 px-4 pb-3 empty:hidden">
        <ReadNotice query={settingsRead} what="scan defaults" />
        <ReadNotice query={models.status} what="AI editor models" />
        <FieldError message={validation} />
      </div>
      <CommandError error={creation.error} />
      <Dialog open={waitingScan !== undefined} onOpenChange={(open) => { if (!open) setWaitingScan(undefined) }}>
        <DialogContent className="border-line-hover bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medium">Scan without the AI editor?</DialogTitle>
            <DialogDescription>The AI editor is off, so picked moments become clips as they are.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button asChild variant="outline"><Link to="/settings/general">Turn on the AI editor</Link></Button>
            <DialogClose asChild><Button variant="outline" type="button">Cancel</Button></DialogClose>
            <Button type="button" onClick={continueWithoutEditor}>Find moments</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  )
}
