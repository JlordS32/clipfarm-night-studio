import type { SelectOption } from '../../shared/select'

export const maximumFilterLength = 200
export const unassignedOption = 'unassigned'
export const stateOptions = [
  { value: '', label: 'All scan states' },
  { value: 'active', label: 'In progress' },
  { value: 'ready', label: 'Scan complete' },
  { value: 'partial', label: 'Partial coverage' },
  { value: 'failed', label: 'Failed' },
  { value: 'no_candidates', label: 'No moments' },
  { value: 'cancelled', label: 'Cancelled' },
]
export const providerOptions = [
  { value: '', label: 'All platforms' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'twitch', label: 'Twitch' },
]
export const sortOptions = [
  { value: '', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
]

export function readLibraryFilters(params: URLSearchParams) {
  const value = (name: string, options: SelectOption[]) => options.find(option => option.value === params.get(name))?.value ?? ''
  const q = (params.get('q') ?? '').trim().slice(0, maximumFilterLength)
  const profile = (params.get('profile_id') ?? '').slice(0, maximumFilterLength)
  const unassigned = !profile && params.get('unassigned') === '1'
  const state = value('state', stateOptions)
  const provider = value('provider', providerOptions)
  const sort = value('sort', sortOptions)
  const criteria = new URLSearchParams()
  if (q) criteria.set('q', q)
  if (profile) criteria.set('profile_id', profile)
  if (unassigned) criteria.set('unassigned', 'true')
  if (state) criteria.set('state', state)
  if (provider) criteria.set('provider', provider)
  if (sort) criteria.set('sort', sort)
  return { q, profile, unassigned, state, provider, sort, criteria }
}
