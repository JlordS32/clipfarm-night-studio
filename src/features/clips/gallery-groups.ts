import type { Clip } from './api'
import { statusOptions, type GalleryGrouping } from './gallery-filters'
import { clipStatus } from './presentation'

const renderMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const renderDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

function groupFor(clip: Clip, grouping: GalleryGrouping, names: ReadonlyMap<string, string>) {
  if (grouping === 'none') return { key: 'all', label: 'All clips', listLabel: 'Gallery clips' }
  if (grouping === 'streamer') {
    const id = clip.profile_id
    const label = id ? names.get(id) ?? 'Unknown streamer' : 'Unassigned streamer'
    return { key: id ?? '', label, listLabel: `Clips for ${label}` }
  }
  if (grouping === 'status') {
    const { group, text } = clipStatus(clip)
    const label = statusOptions.find(option => option.value === group)?.label ?? text
    return { key: group, label, listLabel: `Clips with status ${label}` }
  }
  const label = (grouping === 'day' ? renderDay : renderMonth).format(new Date(clip.created_at))
  return { key: label, label, listLabel: `Clips rendered ${grouping === 'day' ? 'on' : 'in'} ${label}` }
}

export function groupGalleryClips(clips: Clip[], grouping: GalleryGrouping, names: ReadonlyMap<string, string>) {
  const groups = new Map<string, ReturnType<typeof groupFor> & { clips: Clip[] }>()
  for (const clip of clips) {
    const group = groupFor(clip, grouping, names)
    const existing = groups.get(group.key)
    if (existing) existing.clips.push(clip)
    else groups.set(group.key, { ...group, clips: [clip] })
  }
  return [...groups.values()]
}
