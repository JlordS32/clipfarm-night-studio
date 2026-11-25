import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { CommandError, QueryError } from '../../shared/feedback'
import { SkeletonRows } from '../../shared/skeleton'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  checkCredentials, credentialsQuery, removeCredentials, saveCredentials,
  type CredentialGroup, type Credentials,
} from './credentials-api'
import { ApiEditorControls } from './api-editor-controls'

// Where an owner gets each provider's credentials. Groups without an entry simply show no link.
const providerConsoles: Record<string, { lead: string; label: string; url: string; tail: string }> = {
  twitch: {
    lead: 'Create an app in the', label: 'Twitch developer console', url: 'https://dev.twitch.tv/console/apps',
    tail: 'and paste its client ID and secret.',
  },
  openai: {
    lead: 'Create a key in the', label: 'OpenAI dashboard', url: 'https://platform.openai.com/api-keys',
    tail: 'and paste it here. Edits with OpenAI API models are billed per token to that key.',
  },
  openrouter: {
    lead: 'Create a key in', label: 'OpenRouter settings', url: 'https://openrouter.ai/settings/keys',
    tail: 'and paste it here. Edits are paid from that account’s credits.',
  },
  anthropic: {
    lead: 'Create a key in the', label: 'Anthropic Console', url: 'https://console.anthropic.com/settings/keys',
    tail: 'and paste it here. Edits with Anthropic API models are billed per token to that key.',
  },
}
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

export function CredentialsPanel() {
  const query = useQuery(credentialsQuery)
  if (query.isPending) return <SkeletonRows count={1} className="settings-rows" />
  if (!query.data) return <div className="px-5 py-4"><QueryError query={query} what="keys" /></div>
  const note = keyStateNotes[query.data.key_state]
  return <>
    {note && <p className="credential-note" role="alert">{note} <span className="text-muted-foreground">({query.data.key_message})</span></p>}
    {query.data.groups.map((group) => <CredentialRow key={group.group} group={group} />)}
  </>
}

function status(group: CredentialGroup) {
  if (!group.configured) return { label: 'Not set', tone: 'wait' } as const
  if (group.check && !group.check.ok) return { label: 'Refused', tone: 'alert' } as const
  return { label: 'Saved', tone: 'live' } as const
}

function CredentialRow({ group }: { group: CredentialGroup }) {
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
  const providerConsole = providerConsoles[group.group]
  const token = group.managed.find((item) => item.expires_at)
  const isApiEditor = apiEditorGroups.has(group.group)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    // A blank field keeps its saved value, so a secret can be replaced without retyping the ID.
    const values = Object.fromEntries(group.fields
      .map((field) => [field.name, String(form.get(field.name) ?? '').trim()] as const)
      .filter(([, value]) => value))
    save.mutate(values)
  }

  return <div className="credential-row" role="group" aria-label={group.label}>
    <div className="credential-summary">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="settings-label">{group.label}</span>
          <span className="credential-status"><i className="status-dot" data-tone={shown.tone} aria-hidden="true" />{shown.label}</span>
        </div>
        <dl className="credential-facts">
          {group.fields.filter((field) => field.configured).map((field) => <div key={field.name}>
            <dt>{field.label}</dt>
            <dd className="font-mono">{field.empty ? 'None' : field.secret ? `•••• ${field.last_four ?? ''}`.trim() : field.value ?? 'Saved'}</dd>
          </div>)}
          {token?.expires_at && <div><dt>Access token</dt><dd>Renewed automatically, valid until {when(token.expires_at)}</dd></div>}
          {group.checked_at && <div><dt>Last check</dt><dd>{group.check?.ok === false ? group.check.message : [when(group.checked_at), group.check?.message].filter(Boolean).join(' · ')}</dd></div>}
        </dl>
        {!group.configured && providerConsole && <p className="mt-1 text-sm text-muted-foreground">
          {providerConsole.lead} <a className="inline-flex items-center gap-0.5 underline underline-offset-4" href={providerConsole.url} target="_blank" rel="noreferrer">
            {providerConsole.label}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a> {providerConsole.tail}
        </p>}
      </div>
      {!editing && <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>{group.configured ? 'Replace' : 'Add'}</Button>
        {group.configured && <Button type="button" variant="outline" size="sm" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? 'Checking…' : 'Check'}
        </Button>}
        {group.configured && (confirmRemove
          ? <Button type="button" variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? 'Removing…' : 'Confirm remove'}
          </Button>
          : <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(true)}>Remove</Button>)}
      </div>}
    </div>
    {isApiEditor && group.configured && <ApiEditorControls group={group} />}
    {group.group === 'compatible' && !group.configured && <p className="mt-1 text-sm text-muted-foreground">
      Point ClipFarm at a local model server such as Ollama (http://localhost:11434/v1) or LM Studio, or any OpenAI-compatible host. Leave the key blank if the server needs none.
    </p>}
    <CommandError error={check.error} />
    <CommandError error={remove.error} />
    {editing && <form className="credential-form" aria-label={`${group.label} keys`} onSubmit={submit} autoComplete="off">
      {group.fields.map((field) => <label key={field.name} className="grid gap-1 text-sm">
        <span className="text-muted-foreground">{field.label}{field.optional ? ' (optional)' : ''}</span>
        <Input name={field.name} type={field.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false}
          maxLength={512} required={!field.configured && !field.optional} defaultValue={field.secret ? undefined : field.value}
          placeholder={field.configured && field.secret ? 'Leave blank to keep the saved one' : undefined} />
      </label>)}
      <p className="text-sm text-muted-foreground">ClipFarm checks these with {group.label} before saving. A secret is never shown again.</p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>{save.isPending ? 'Checking…' : 'Check and save'}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => { setEditing(false); save.reset() }}>Cancel</Button>
      </div>
      <CommandError error={save.error} />
    </form>}
  </div>
}
