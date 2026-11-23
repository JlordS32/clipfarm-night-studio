import type { FormEvent } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, type SelectOption } from '../../shared/select'
import { maximumFilterLength, providerOptions, sortOptions, stateOptions, unassignedOption, type readLibraryFilters } from './library-criteria'

type Props = {
  filters: ReturnType<typeof readLibraryFilters>
  profiles: SelectOption[]
  filtered: boolean
  update: (changes: Record<string, string>) => void
  clear: () => void
}

export function RecordingLibraryFilters({ filters, profiles, filtered, update, clear }: Props) {
  const streamerOptions = [{ value: '', label: 'All streamers' }, ...profiles, { value: unassignedOption, label: 'Unassigned' }]
  if (filters.profile && !profiles.some(option => option.value === filters.profile)) {
    streamerOptions.push({ value: filters.profile, label: 'Selected streamer' })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = new FormData(event.currentTarget).get('q')
    if (typeof term === 'string') update({ q: term.trim() })
  }

  return (
    <section className="recording-library-filters" aria-label="Recording filters">
      <form className="recording-library-search" onSubmit={submit}>
        <Search size={16} aria-hidden="true" />
        <Input key={filters.q} name="q" type="search" aria-label="Search recordings" placeholder="Search recordings"
          maxLength={maximumFilterLength} defaultValue={filters.q} />
        <Button type="submit" variant="outline" size="sm">Search</Button>
      </form>
      <div className="recording-library-controls">
        <Select aria-label="Filter by streamer" options={streamerOptions}
          value={filters.unassigned ? unassignedOption : filters.profile}
          onChange={id => update({ profile_id: id === unassignedOption ? '' : id, unassigned: id === unassignedOption ? '1' : '' })} />
        <Select aria-label="Filter by platform" options={providerOptions} value={filters.provider}
          onChange={provider => update({ provider })} />
        <Select aria-label="Filter by scan state" options={stateOptions} value={filters.state}
          onChange={state => update({ state })} />
        <Select aria-label="Sort recordings" options={sortOptions} value={filters.sort}
          onChange={sort => update({ sort })} />
        {filtered && <Button variant="ghost" size="sm" type="button" onClick={clear}>Clear filters</Button>}
      </div>
    </section>
  )
}
