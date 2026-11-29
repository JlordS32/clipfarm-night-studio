import type { FormEvent } from 'react'
import { CalendarDays, ChevronDown, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '../../shared/select'
import { ProfileFilter } from '../streamers'
import { durationOptions, publicationOptions, earliestGalleryDate, groupOptions, latestGalleryDate, maxSearchLength, readGalleryFilters, sortOptions, statusOptions, type GalleryGrouping } from './gallery-filters'

type Props = {
  filters: ReturnType<typeof readGalleryFilters>
  update: (changes: Record<string, string>) => void
  clear: () => void
  filtered: boolean
  grouping: GalleryGrouping
}

export function GalleryToolbar({ filters, update, clear, filtered, grouping }: Props) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('q')
    if (typeof value === 'string') update({ q: value.trim() })
  }

  return (
    <section className="gallery-toolbar" aria-label="Gallery filters">
      <div className="gallery-toolbar-row">
        <form className="gallery-search" onSubmit={search}>
          <Search size={16} aria-hidden="true" />
          <Input key={filters.q} name="q" type="search" aria-label="Search clip titles" placeholder="Search clip titles"
            maxLength={maxSearchLength} defaultValue={filters.q} />
          <Button type="submit" variant="outline" size="sm">Search</Button>
        </form>
        <div className="gallery-filter-fields">
          <Select compact aria-label="Filter by review status" options={statusOptions}
            value={filters.status} onChange={(status) => update({ status })} />
          <Select compact aria-label="Filter by publishing" options={publicationOptions}
            value={filters.publication} onChange={(publication) => update({ publication })} />
          <ProfileFilter />
          <Select compact aria-label="Filter by clip duration" options={durationOptions}
            value={filters.duration} onChange={(duration) => update({ duration })} />
          <Select compact aria-label="Sort clips" options={sortOptions}
            value={filters.sort} onChange={(sort) => update({ sort })} />
        </div>
      </div>
      <div className="gallery-toolbar-row gallery-toolbar-secondary">
        <div className="gallery-group-control">
          <span aria-hidden="true">Group by</span>
          <Select compact aria-label="Group clips by" options={[...groupOptions]} value={grouping}
            onChange={(group) => update({ group })} />
        </div>
        <details open={Boolean(filters.from || filters.through) || undefined}>
          <summary><CalendarDays size={15} aria-hidden="true" />Render dates<ChevronDown size={14} aria-hidden="true" /></summary>
          <div className="gallery-date-fields">
            <label>From<Input type="date" aria-label="Rendered from" value={filters.from}
              min={earliestGalleryDate} max={filters.through || latestGalleryDate}
              onChange={(event) => update({ from: event.target.value })} /></label>
            <label>Through<Input type="date" aria-label="Rendered through" value={filters.through}
              min={filters.from || earliestGalleryDate} max={latestGalleryDate}
              onChange={(event) => update({ through: event.target.value })} /></label>
            {(filters.from || filters.through) && <Button type="button" variant="ghost" size="sm"
              onClick={() => update({ from: '', through: '' })}>Clear dates</Button>}
          </div>
          {filters.invalidRange && <p className="text-sm text-destructive" role="alert">Start date must be on or before the end date.</p>}
        </details>
        {filtered && <Button type="button" variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
      </div>
    </section>
  )
}
