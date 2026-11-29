import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { PosterSkeletons } from './clip-skeletons'
import { CheckSquare, Grid2X2, Grid3X3 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { QueryError } from '../../shared/feedback'
import { streamersQuery } from '../streamers'
import { galleryClipQuery } from './api'
import { ClipCard } from './clip-card'
import { defaultGalleryStatus, groupOptions, readGalleryFilters } from './gallery-filters'
import { groupGalleryClips } from './gallery-groups'
import { GalleryToolbar } from './gallery-toolbar'
import { GallerySelectionBar } from './gallery-selection'
import { useGallerySelection } from './use-gallery-selection'
import { loadedClips } from './presentation'
import './gallery.css'

const densityOptions = [
  { value: '', label: 'Larger previews', Icon: Grid2X2 },
  { value: 'compact', label: 'Compact previews', Icon: Grid3X3 },
] as const

export function GalleryPage() {
  const [params, setParams] = useSearchParams()
  const filters = readGalleryFilters(params)
  const density = params.get('density') === 'compact' ? 'compact' : ''
  const query = useInfiniteQuery({ ...galleryClipQuery(filters.profileId, filters.criteria), enabled: !filters.invalidRange })
  const grouping = groupOptions.find(option => option.value === params.get('group'))?.value ?? ''
  const profiles = useQuery({ ...streamersQuery, enabled: grouping === 'streamer' })
  const clips = loadedClips(query.data?.pages)
  const groups = groupGalleryClips(clips, grouping, new Map(profiles.data?.map(profile => [profile.id, profile.name])))
  const gallerySearch = params.toString()
  const filtered = Boolean(filters.q || filters.status !== defaultGalleryStatus || filters.publication || filters.profileId || filters.duration || filters.from || filters.through)
  const gallery = useRef<HTMLElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  const [focusTarget, setFocusTarget] = useState<{ runId?: string }>()
  const selection = useGallerySelection(clips.map(clip => clip.run_id))
  useEffect(() => {
    if (!focusTarget) return
    const { runId } = focusTarget
    const poster = runId && gallery.current?.querySelector<HTMLElement>(`[data-gallery-clip="${CSS.escape(runId)}"] a`)
    if (poster) poster.focus()
    else count.current?.focus()
  }, [focusTarget])

  async function loadMore() {
    const known = new Set(clips.map(clip => clip.run_id))
    const result = await query.fetchNextPage()
    if (result.isSuccess) {
      const firstNew = loadedClips(result.data.pages).find(clip => !known.has(clip.run_id))
      setFocusTarget({ runId: firstNew?.run_id })
    }
  }

  function update(changes: Record<string, string>) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace: true })
  }

  const clear = () => update({ q: '', status: '', publication: '', profile_id: '', duration: '', from: '', through: '' })

  return (
    <section ref={gallery} className="clip-gallery" aria-labelledby="gallery-heading">
      <header className="gallery-heading">
        <h1 id="gallery-heading">Gallery</h1>
        <div className="gallery-view-options">
          {clips.length > 0 && !selection.selecting && <Button type="button" variant="outline" size="sm" onClick={selection.start}>
            <CheckSquare aria-hidden="true" />Select
          </Button>}
          <Link to="/review?status=review" className="gallery-queue-link">Review queue <span aria-hidden="true">↗</span></Link>
          <div className="gallery-density" role="group" aria-label="Preview size">
            {densityOptions.map(({ value, label, Icon }) => (
              <Button key={value} type="button" variant="ghost" size="icon-sm" aria-label={label}
                aria-pressed={density === value} title={label} onClick={() => update({ density: value })}>
                <Icon aria-hidden="true" />
              </Button>
            ))}
          </div>
        </div>
      </header>

      <GalleryToolbar filters={filters} filtered={filtered} update={update} clear={clear} grouping={grouping} />
      <GallerySelectionBar selection={selection} shownCount={clips.length}
        publishedCount={clips.filter((clip) => clip.published && selection.chosen.includes(clip.run_id)).length} />
      {query.isPending && !filters.invalidRange && <PosterSkeletons gallery density={density} />}
      <QueryError query={query} what="gallery clips" />
      {query.isSuccess && clips.length === 0 && (
        <div className="gallery-message">
          <p>{filtered ? 'No clips match these filters.' : 'Rendered clips will appear here.'}</p>
          {filtered
            ? <Button variant="outline" size="sm" onClick={clear}>Show all clips</Button>
            : <Link to="/" className="gallery-queue-link">Find moments <span aria-hidden="true">↗</span></Link>}
        </div>
      )}
      {groups.map(({ key, label, listLabel, clips: items }) => (
        <section className="gallery-group" key={key} aria-label={label}>
          {grouping !== 'none' && <h2>{label}</h2>}
          <ul className="clip-posters gallery-posters" data-density={density} aria-label={listLabel}>
            {items.map(clip => <ClipCard key={clip.run_id} clip={clip} poster gallerySearch={gallerySearch ? `?${gallerySearch}` : ''}
              selection={{ selecting: selection.selecting, checked: selection.isSelected(clip.run_id), toggle: (event) => selection.toggle(clip.run_id, event) }} />)}
          </ul>
        </section>
      ))}
      {query.isFetchingNextPage && <PosterSkeletons gallery density={density} count={3} />}
      {clips.length > 0 && <footer className="gallery-footer">
        <span ref={count} role="status" tabIndex={-1}>{clips.length} {clips.length === 1 ? 'clip' : 'clips'} shown</span>
        {query.hasNextPage && <Button variant="outline" onClick={() => void loadMore()} disabled={query.isFetching}>
          {query.isFetchingNextPage ? 'Loading clips…' : 'Load more clips'}
        </Button>}
      </footer>}
    </section>
  )
}
