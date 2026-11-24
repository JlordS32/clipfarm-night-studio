import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { Select } from '../../shared/select'
import { ReadNotice } from '../../shared/feedback'
import { profileQueryParam, streamersQuery } from './api'

export function ProfileFilter() {
  const [params, setParams] = useSearchParams()
  const query = useQuery(streamersQuery)
  const value = params.get(profileQueryParam) ?? ''
  const options = [
    { value: '', label: 'All streamers' },
    ...(query.data ?? []).map((profile) => ({ value: profile.id, label: profile.name })),
  ]
  if (value && !options.some((option) => option.value === value)) {
    options.push({ value, label: 'Selected streamer' })
  }
  return <div className="grid min-w-0 justify-items-start gap-1 empty:hidden">
    {(!!query.data?.length || value) && <Select compact aria-label="Filter by streamer" className="mt-0 max-w-56" value={value} options={options}
    onChange={(id) => {
      const next = new URLSearchParams(params)
      if (id) next.set(profileQueryParam, id)
      else next.delete(profileQueryParam)
      setParams(next, { replace: true })
    }} />}
    <ReadNotice query={query} what="streamer filters" />
  </div>
}
