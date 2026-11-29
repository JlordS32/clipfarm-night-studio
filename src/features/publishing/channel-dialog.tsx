import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CommandError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { streamersQuery } from '../streamers'
import { updateChannel, type Channel, type Visibility } from './api'
import { tagList, visibilityChoices } from './presentation'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const templateMaximum = 2000

// A channel's starting metadata for new uploads, and which streamers' clips are proposed for it.
export function ChannelDialog({ channel, open, setOpen }: { channel: Channel; open: boolean; setOpen: (open: boolean) => void }) {
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="font-medium">{channel.title} defaults</DialogTitle>
        <DialogDescription>Each upload starts from these. You can still change them before publishing.</DialogDescription>
      </DialogHeader>
      {open && <ChannelForm channel={channel} done={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>
}

function ChannelForm({ channel, done }: { channel: Channel; done: () => void }) {
  const youtube = channel.provider === 'youtube'
  const choices = visibilityChoices(channel.provider)
  const saved = channel.defaults.visibility
  const [visibility, setVisibility] = useState<Visibility>(choices.some((choice) => choice.value === saved) && saved ? saved : choices[0].value)
  const [routed, setRouted] = useState(() => new Set(channel.profile_ids ?? []))
  const [automatic, setAutomatic] = useState(Boolean(channel.auto_publish_since))
  const [filter, setFilter] = useState('')
  const streamers = useQuery(streamersQuery)
  const cache = useQueryClient()
  const notify = useToast()
  const save = useMutation({
    mutationFn: (change: Parameters<typeof updateChannel>[1]) => updateChannel(channel.id, change),
    onSuccess: () => { notify({ text: `Saved ${channel.title} defaults` }); done() },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })
  const shown = (streamers.data ?? []).filter((profile) => profile.name.toLowerCase().includes(filter.trim().toLowerCase()))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    save.mutate({
      defaults: {
        visibility,
        description_template: String(fields.get('template') ?? ''),
        tags: youtube ? tagList(String(fields.get('tags') ?? '')) : [],
      },
      profile_ids: [...routed],
      auto_publish: automatic,
    })
  }

  return <form className="grid gap-4" onSubmit={submit} aria-label={`${channel.title} defaults`}>
    {choices.length > 1 && <label className="grid gap-1 text-sm">Visibility
      <Select value={visibility} onChange={(value) => setVisibility(value as Visibility)} options={choices} className="mt-0" />
    </label>}
    <label className="grid gap-1 text-sm">{youtube ? 'Description' : 'Caption'}
      <Textarea name="template" maxLength={templateMaximum} defaultValue={channel.defaults.description_template ?? (youtube ? '{caption}\n\n#Shorts {hashtags}' : '{caption}\n\n{hashtags}')} />
      <span className="text-xs text-muted-foreground">{'{caption}'} is the AI editor’s description of the clip, {'{hashtags}'} its hashtags; {'{title}'}, {'{creator}'} and {'{source_url}'} work too. The credit line follows, and you can edit all of it before publishing.</span>
    </label>
    {youtube && <label className="grid gap-1 text-sm">Tags every upload starts with
      <Input name="tags" defaultValue={(channel.defaults.tags ?? []).join(', ')} placeholder="gta rp, gaming" />
      <span className="text-xs text-muted-foreground">Separate tags with commas. The streamer’s name and the AI editor’s tags are added after these.</span>
    </label>}
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Streamers proposed for this channel</legend>
      <ReadNotice query={streamers} what="streamers" />
      {(streamers.data?.length ?? 0) > 8 && <Input aria-label="Filter streamers" placeholder="Filter streamers" value={filter}
        onChange={(event) => setFilter(event.target.value)} className="h-8" />}
      <ul className="grid max-h-48 gap-1 overflow-y-auto pr-1">
        {shown.map((profile) => <li key={profile.id}>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={routed.has(profile.id)} onCheckedChange={(checked) => setRouted((current) => {
              const next = new Set(current)
              if (checked === true) next.add(profile.id)
              else next.delete(profile.id)
              return next
            })} />{profile.name}
          </label>
        </li>)}
      </ul>
      {streamers.data && !streamers.data.length && <p className="text-sm text-muted-foreground">No streamers yet.</p>}
      <p className="text-xs text-muted-foreground">A streamer goes to one channel; choosing it here moves it from another.</p>
    </fieldset>
    <label className="flex items-start justify-between gap-4 text-sm">
      <span className="grid gap-1">
        <span>Publish approved clips automatically</span>
        <span className="text-xs text-muted-foreground">Clips of the streamers above upload with these details as soon as you approve them. Only clips approved after you turn this on.</span>
      </span>
      <Switch checked={automatic} onCheckedChange={setAutomatic} aria-label="Publish approved clips automatically" />
    </label>
    <CommandError error={save.error} />
    <Button type="submit" className="justify-self-start" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save defaults'}</Button>
  </form>
}
