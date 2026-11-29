import { useState } from 'react'
import { Popover } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { PlatformMark } from '../../shared/platform-mark'
import { ProfileAvatar } from '../streamers'
import type { Channel } from './api'

// Choose a channel on any platform by typing, for owners with many. A channel that already has this clip says so, and
// the streamer's own channel is marked, so the right one is found at a glance.
export function ChannelPicker({ channels, value, suggested, used, onChange }: {
  channels: Channel[]; value: number | undefined; suggested: number | null; used: number[]; onChange: (id: number) => void
}) {
  const [open, setOpen] = useState(false)
  const chosen = channels.find((channel) => channel.id === value)
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild>
      <button type="button" role="combobox" aria-label="Channel" aria-expanded={open} className="streamer-picker-trigger" style={{ width: "100%", maxWidth: "none" }}>
        {chosen && <PlatformMark platform={chosen.provider} size={16} />}
        {chosen && <ProfileAvatar name={chosen.title.replace(/^@/, '')} url={chosen.avatar_url} tiny />}
        <span className="truncate">{chosen?.title ?? 'Choose a channel'}</span>
        <ChevronDown aria-hidden="true" className="streamer-picker-chevron" />
      </button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content align="start" sideOffset={4} className="streamer-picker-panel">
        <Command>
          <CommandInput placeholder="Find a channel" aria-label="Find a channel" />
          <CommandList>
            <CommandEmpty>No channel matches</CommandEmpty>
            <CommandGroup heading={`${channels.length} ${channels.length === 1 ? 'channel' : 'channels'}`}>
              {channels.map((channel) => <CommandItem key={channel.id} value={`${channel.title} ${channel.id}`} keywords={[channel.title, channel.provider]}
                onSelect={() => { setOpen(false); onChange(channel.id) }}>
                <PlatformMark platform={channel.provider} size={16} />
                <ProfileAvatar name={channel.title.replace(/^@/, '')} url={channel.avatar_url} tiny />
                <span className="min-w-0 flex-1 truncate">{channel.title}</span>
                {used.includes(channel.id) ? <span className="text-xs text-muted-foreground">Has this clip</span>
                  : channel.id === suggested && <span className="text-xs text-muted-foreground">Streamer’s channel</span>}
                {channel.id === value && <Check aria-hidden="true" className="text-primary" />}
              </CommandItem>)}
            </CommandGroup>
          </CommandList>
        </Command>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}
