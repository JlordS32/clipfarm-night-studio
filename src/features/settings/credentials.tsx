import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { CommandError, QueryError } from '../../shared/feedback'
import { SkeletonRows } from '../../shared/skeleton'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  checkCredentials, credentialsQuery, managedModels, removeCredentials, saveCredentials,
  type CredentialGroup, type Credentials,
} from './credentials-api'
import { ApiEditorControls } from './api-editor-controls'

// What each provider is for, in a few words, and where its credentials come from. The how-to shows only
// while a key is being added, so the list stays one calm line per provider.
const providers: Record<string, { purpose: string; setup?: { lead: string; label: string; url: string; tail: string } }> = {
  twitch: {
    purpose: 'Live status and media for Twitch channels',
    setup: {
      lead: 'Create an app in the', label: 'Twitch developer console', url: 'https://dev.twitch.tv/console/apps',
      tail: 'and paste its client ID and secret.',
    },
  },
  anthropic: {
    purpose: 'Claude models, billed per token',
    setup: { lead: 'Create a key in the', label: 'Anthropic Console', url: 'https://console.anthropic.com/settings/keys', tail: 'and paste it here.' },
  },
  openai: {
    purpose: 'GPT models, billed per token',
    setup: { lead: 'Create a key in the', label: 'OpenAI dashboard', url: 'https://platform.openai.com/api-keys', tail: 'and paste it here.' },
  },
  openrouter: {
    purpose: 'Models from many labs, paid from your credits',
    setup: { lead: 'Create a key in', label: 'OpenRouter settings', url: 'https://openrouter.ai/settings/keys', tail: 'and paste it here.' },
  },
  compatible: { purpose: 'Ollama, LM Studio or any OpenAI-compatible server' },
}
const compatibleHelp = 'Use the server’s OpenAI address, such as http://localhost:11434/v1 for Ollama. Leave the key blank if the server needs none.'
const keyStateNotes: Partial<Record<Credentials['key_state'], string>> = {
  locked: 'This machine has no copy of the secrets key, so saved keys cannot be read here. Run clipfarm secrets import-key on the backend machine.',
  mismatched: 'This machine holds a different secrets key from the one the database was sealed with. Import the right key with clipfarm secrets import-key.',
  unavailable: 'The backend cannot reach its secrets key store.',
}
const apiEditorGroups = new Set(['anthropic', 'openai', 'openrouter', 'compatible'])
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function when(value: string | null | undefined) {
  return value ? timestamp.format(new Date(value)) : undefined
}

export function CredentialsPanel({ groups }: { groups: readonly string[] }) {
  const query = useQuery(credentialsQuery)
  // One provider is open at a time, so its details never push the others out of view.
  const [open, setOpen] = useState<string>()
  if (query.isPending) return <SkeletonRows count={1} className="settings-rows" />
  if (!query.data) return <div className="px-5 py-4"><QueryError query={query} what="keys" /></div>
  const note = keyStateNotes[query.data.key_state]
  return <>
    {note && <p className="credential-note" role="alert">{note} <span className="text-muted-foreground">({query.data.key_message})</span></p>}
    {query.data.groups.filter((group) => groups.includes(group.group)).map((group) =>
      <CredentialRow key={group.group} group={group} open={open === group.group}
        onOpen={() => setOpen(group.group)} onClose={() => setOpen(undefined)} />)}
  </>
}

function status(group: CredentialGroup) {
  if (!group.configured) return { label: 'Not set', tone: undefined }
  if (group.check && !group.check.ok) return { label: 'Refused', tone: 'alert' } as const
  if (group.group === 'compatible') {
    const found = managedModels(group, 'models').length
    const tested = managedModels(group, 'probed').length
    return { label: `Ready · ${tested} of ${found} tested`, tone: 'live' } as const
  }
  const models = managedModels(group, 'models').length
  return { label: models ? `Ready · ${models} ${models === 1 ? 'model' : 'models'}` : 'Ready', tone: 'live' } as const
}

function CredentialRow({ group, open, onOpen, onClose }: {
  group: CredentialGroup; open: boolean; onOpen: () => void; onClose: () => void
}) {
  const cache = useQueryClient()
  const notify = useToast()
  const [editing, setEditing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ['secrets'] })
    void cache.invalidateQueries({ queryKey: ['settings'] })
  }
  const save = useMutation({
    mutationFn: (values: Record<string, string>) => saveCredentials(group.group, values),
    onSuccess: () => {
      setEditing(false)
      notify({ text: `${group.label} keys checked and saved` })
      refresh()
    },
  })
  const check = useMutation({
    mutationFn: () => checkCredentials(group.group),
    onSuccess: (result) => notify({ text: result.check?.message ?? `${group.label} keys checked` }),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: () => removeCredentials(group.group),
    onSuccess: () => {
      setConfirmRemove(false)
      notify({ text: `${group.label} keys removed` })
      refresh()
    },
  })
  const shown = status(group)
  const provider = providers[group.group]
  const token = group.managed.find((item) => item.expires_at)
  const showForm = editing || !group.configured
  const detailId = `credential-${group.group}`

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    // A blank field keeps its saved value, so a secret can be replaced without retyping the ID.
    const values = Object.fromEntries(group.fields
      .map((field) => [field.name, String(form.get(field.name) ?? '').trim()] as const)
      .filter(([, value]) => value))
    save.mutate(values)
  }

  function cancel() {
    save.reset()
    setEditing(false)
    if (!group.configured) onClose()
  }

  return <div className="credential-row" role="group" aria-label={group.label} data-open={open || undefined}>
    <div className="credential-summary">
      <div className="min-w-0">
        <p className="settings-label">{group.label}</p>
        {provider && <p className="credential-purpose">{provider.purpose}</p>}
      </div>
      <span className="credential-status" data-tone={shown.tone}>
        {shown.tone && <i className="status-dot" data-tone={shown.tone} aria-hidden="true" />}{shown.label}
      </span>
      {open
        ? <Button type="button" variant="ghost" size="sm" aria-expanded="true" aria-controls={detailId} onClick={() => { cancel(); onClose() }}>Close</Button>
        : <Button type="button" variant={group.configured ? 'ghost' : 'outline'} size="sm" aria-expanded="false" aria-controls={detailId}
          onClick={onOpen}>{group.configured ? 'Manage' : 'Add'}</Button>}
    </div>

    {open && <div className="credential-detail" id={detailId}>
      <section className="credential-part" aria-label={`${group.label} key`}>
        <h3>Key</h3>
        {showForm
          ? <form className="credential-form" aria-label={`${group.label} keys`} onSubmit={submit} autoComplete="off">
            {provider?.setup && <p className="text-sm text-muted-foreground">
              {provider.setup.lead} <a className="inline-flex items-center gap-0.5 text-ink underline underline-offset-4" href={provider.setup.url} target="_blank" rel="noreferrer">
                {provider.setup.label}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a> {provider.setup.tail}
            </p>}
            {group.group === 'compatible' && <p className="text-sm text-muted-foreground">{compatibleHelp}</p>}
            {group.fields.map((field) => <label key={field.name} className="grid gap-1.5 text-sm">
              <span className="font-medium">{field.label}{field.optional ? ' (optional)' : ''}</span>
              <Input name={field.name} type={field.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false}
                maxLength={512} required={!field.configured && !field.optional} defaultValue={field.secret ? undefined : field.value}
                placeholder={field.configured && field.secret ? 'Leave blank to keep the saved one' : undefined} />
            </label>)}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={save.isPending}>{save.isPending ? 'Checking…' : 'Check and save'}</Button>
              <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={cancel}>Cancel</Button>
              <span className="text-xs text-muted-foreground">Checked with {group.label} first. A secret is never shown again.</span>
            </div>
            <CommandError error={save.error} />
          </form>
          : <>
            <dl className="credential-facts">
              {group.fields.map((field) => <div key={field.name}>
                <dt>{field.label}</dt>
                <dd>{field.empty ? 'None' : field.secret ? `•••• ${field.last_four ?? ''}`.trim() : field.value ?? 'Saved'}</dd>
              </div>)}
              {token?.expires_at && <div><dt>Access token</dt><dd>Renewed automatically, valid until {when(token.expires_at)}</dd></div>}
              {group.checked_at && <div><dt>Last check</dt>
                <dd>{group.check?.ok === false ? group.check.message : [when(group.checked_at), group.check?.message].filter(Boolean).join(' · ')}</dd></div>}
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>Replace</Button>
              <Button type="button" variant="outline" size="sm" disabled={check.isPending} onClick={() => check.mutate()}>
                {check.isPending ? 'Checking…' : 'Check'}
              </Button>
              {confirmRemove
                ? <Button type="button" variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate()}>
                  {remove.isPending ? 'Removing…' : 'Confirm remove'}
                </Button>
                : <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>Remove</Button>}
            </div>
            <CommandError error={check.error} />
            <CommandError error={remove.error} />
          </>}
      </section>
      {apiEditorGroups.has(group.group) && group.configured && !editing && <ApiEditorControls group={group} />}
    </div>}
  </div>
}
