import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import { CommandError, FieldError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { createStreamer, maximumNameLength } from './api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

const maximumLinkLength = 2000

type Added = { id: string; name: string }

// A streamer from one channel link; more channels are linked on their page afterwards. Without `onAdded`, the new
// streamer's page opens.
export function AddStreamerDialog({ onAdded, label = 'Add streamer' }: { onAdded?: (profile: Added) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button size="sm" variant={onAdded ? 'outline' : 'default'}><Plus aria-hidden="true" />{label}</Button>
    </DialogTrigger>
    <DialogContent className="border-line-hover bg-popover sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="font-medium">Add streamer</DialogTitle>
        <DialogDescription>Paste their YouTube or Twitch channel link, or a link to one of their videos. ClipFarm finds the channel and its icon.</DialogDescription>
      </DialogHeader>
      {open && <AddStreamerForm done={() => setOpen(false)} onAdded={onAdded} />}
    </DialogContent>
  </Dialog>
}

function AddStreamerForm({ done, onAdded }: { done: () => void; onAdded?: (profile: Added) => void }) {
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [missing, setMissing] = useState(false)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const notify = useToast()
  const create = useMutation({
    mutationFn: () => createStreamer(url.trim(), name.trim() || undefined),
    onSuccess: (profile) => {
      void cache.invalidateQueries({ queryKey: ['streamers'] })
      done()
      if (onAdded) return onAdded(profile)
      notify({ text: `Added ${profile.name}` })
      void navigate(`/streamers/${encodeURIComponent(profile.id)}`)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    setMissing(!url.trim())
    if (url.trim()) create.mutate()
  }

  return <form className="grid gap-4" onSubmit={submit} noValidate>
    <label className="grid gap-1.5 text-sm font-medium">
      Channel link
      <Input value={url} maxLength={maximumLinkLength} placeholder="https://www.twitch.tv/streamer" autoFocus
        aria-invalid={missing} aria-describedby={missing ? 'add-streamer-missing' : undefined}
        onChange={(event) => { setUrl(event.target.value); setMissing(false) }} />
      {missing && <span id="add-streamer-missing"><FieldError message="Paste a channel link." /></span>}
    </label>
    <label className="grid gap-1.5 text-sm font-medium">
      Name <span className="-mt-1 text-xs font-normal text-muted-foreground">Optional. Leave empty to use the channel’s name.</span>
      <Input value={name} maxLength={maximumNameLength} onChange={(event) => setName(event.target.value)} />
    </label>
    <CommandError error={create.error} />
    <DialogFooter>
      <Button type="button" variant="outline" onClick={done}>Cancel</Button>
      <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Finding the channel…' : 'Add streamer'}</Button>
    </DialogFooter>
  </form>
}
