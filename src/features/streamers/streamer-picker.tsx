import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Popover } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { streamersQuery } from './api'
import { ProfileAvatar } from './profile-avatar'

// Entries above the streamer list that are not streamers: "All streamers", "Unassigned", "No streamer".
export type PickerChoice = { value: string; label: string }

// Choose one streamer by typing, for workspaces with many. The list shows each streamer's avatar and how many
// recordings they have, so two similar names stay apart.
export function StreamerPicker({
  id, label, value, choices, onChange, profileIds, placeholder, fallbackLabel = 'Selected streamer',
  compact = false, disabled = false, className, 'aria-describedby': describedBy,
}: {
  id?: string; 'aria-describedby'?: string
  label: string; value: string; choices: PickerChoice[]; onChange: (value: string) => void
  profileIds?: ReadonlySet<string>; placeholder?: string
  fallbackLabel?: string; compact?: boolean; disabled?: boolean; className?: string
}) {
  const [open, setOpen] = useState(false)
  const streamers = useQuery(streamersQuery)
  const profiles = (streamers.data ?? []).filter((profile) => !profileIds || profileIds.has(profile.id))
  const chosen = profiles.find(profile => profile.id === value)
  const choice = choices.find(item => item.value === value)
  const shown = chosen?.name ?? choice?.label ?? (value ? fallbackLabel : placeholder ?? choices[0]?.label ?? '')

  function pick(next: string) {
    setOpen(false)
    if (next !== value) onChange(next)
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (next && streamers.isError) void streamers.refetch() }}>
      <Popover.Trigger asChild>
        <button id={id} type="button" role="combobox" aria-label={label} aria-describedby={describedBy} aria-expanded={open} disabled={disabled}
          className={cn('streamer-picker-trigger', compact && 'streamer-picker-compact', className)}>
          {chosen && <ProfileAvatar name={chosen.name} url={chosen.avatar_url} tiny />}
          <span className="truncate">{shown}</span>
          <ChevronDown aria-hidden="true" className="streamer-picker-chevron" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} className="streamer-picker-panel">
          <Command>
            <CommandInput placeholder="Find a streamer" aria-label={`Find a streamer for ${label.toLowerCase()}`} />
            <CommandList>
              <CommandEmpty>No streamer matches</CommandEmpty>
              {choices.length > 0 && <CommandGroup>
                {choices.map(item => <CommandItem key={item.value || 'none'} value={`choice ${item.label}`} onSelect={() => pick(item.value)}>
                  <span className="flex-1">{item.label}</span>
                  {item.value === value && <Check aria-hidden="true" className="text-primary" />}
                </CommandItem>)}
              </CommandGroup>}
              {profiles.length > 0 && <CommandGroup heading={`${profiles.length} ${profiles.length === 1 ? 'streamer' : 'streamers'}`}>
                {profiles.map(profile => <CommandItem key={profile.id} value={`${profile.name} ${profile.id}`} keywords={[profile.name]}
                  onSelect={() => pick(profile.id)}>
                  <ProfileAvatar name={profile.name} url={profile.avatar_url} tiny />
                  <span className="min-w-0 flex-1 truncate">{profile.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {profile.recording_count} {profile.recording_count === 1 ? 'recording' : 'recordings'}
                  </span>
                  {profile.id === value && <Check aria-hidden="true" className="text-primary" />}
                </CommandItem>)}
              </CommandGroup>}
            </CommandList>
          </Command>
          {streamers.isError && <p className="streamer-picker-note">Couldn’t load streamers. Close and open this list to try again.</p>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
