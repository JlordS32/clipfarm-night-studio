import { z } from 'zod'

export const maxSearchLength = 200
const shortClipMs = 15_000
const longClipMs = 30_000

// The gallery is for finished work, so it opens on approved clips.
export const defaultGalleryStatus = 'approved'
export const statusOptions = [
  { value: 'approved', label: 'Approved' },
  { value: 'all', label: 'All statuses' },
  { value: 'review', label: 'Needs review' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'changes_requested', label: 'Changes requested' },
  { value: 'other', label: 'Other states' },
]
export const publicationOptions = [
  { value: '', label: 'Any publishing' },
  { value: 'published', label: 'Published' },
  { value: 'not_published', label: 'Not published' },
]
export const durationOptions = [
  { value: '', label: 'Any duration' },
  { value: 'short', label: 'Under 15 seconds', max: shortClipMs - 1 },
  { value: 'medium', label: '15 to 30 seconds', min: shortClipMs, max: longClipMs },
  { value: 'long', label: 'Over 30 seconds', min: longClipMs + 1 },
]
export const sortOptions = [
  { value: '', label: 'Newest renders' },
  { value: 'oldest', label: 'Oldest renders' },
]
export const groupOptions = [
  { value: '', label: 'Render month' },
  { value: 'day', label: 'Render day' },
  { value: 'streamer', label: 'Streamer' },
  { value: 'status', label: 'Review status' },
  { value: 'none', label: 'No grouping' },
] as const
export type GalleryGrouping = typeof groupOptions[number]['value']

export const earliestGalleryDate = '1900-01-01'
export const latestGalleryDate = '9998-12-31'
const dateSchema = z.iso.date().refine(value => value >= earliestGalleryDate && value <= latestGalleryDate)

function localBoundary(day: string, followingDay = false) {
  if (!followingDay) return new Date(`${day}T00:00:00`).toISOString()
  const calendar = new Date(`${day}T00:00:00Z`)
  calendar.setUTCDate(calendar.getUTCDate() + 1)
  return new Date(`${calendar.toISOString().slice(0, 10)}T00:00:00`).toISOString()
}

export function readGalleryFilters(params: URLSearchParams) {
  const q = (params.get('q') ?? '').trim().slice(0, maxSearchLength)
  const profileId = (params.get('profile_id') ?? '').trim().slice(0, maxSearchLength)
  const status = statusOptions.find(option => option.value === params.get('status'))?.value ?? defaultGalleryStatus
  const publication = publicationOptions.find(option => option.value === params.get('publication'))?.value ?? ''
  const duration = durationOptions.find(option => option.value === params.get('duration'))
  const sort = params.get('sort') === 'oldest' ? 'oldest' : ''
  const from = dateSchema.safeParse(params.get('from')).data ?? ''
  const through = dateSchema.safeParse(params.get('through')).data ?? ''
  const invalidRange = Boolean(from && through && from > through)
  const criteria = new URLSearchParams()
  if (q) criteria.set('q', q)
  if (status !== 'all') criteria.set('status', status)
  if (sort) criteria.set('sort', sort)
  if (publication) criteria.set('publication', publication)
  if (from) criteria.set('rendered_from', localBoundary(from))
  if (through) criteria.set('rendered_before', localBoundary(through, true))
  if (duration?.min) criteria.set('min_duration_ms', String(duration.min))
  if (duration?.max) criteria.set('max_duration_ms', String(duration.max))
  return { q, profileId, status, publication, duration: duration?.value ?? '', sort, from, through, invalidRange, criteria }
}
