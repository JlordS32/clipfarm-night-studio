import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { ReadNotice } from '../../shared/feedback'
import { profileQueryParam, streamersQuery } from './api'
import { StreamerPicker } from './streamer-picker'

export function ProfileFilter() {
  const [params, setParams] = useSearchParams()
  const query = useQuery(streamersQuery)
  const value = params.get(profileQueryParam) ?? ''
  return <div className="grid min-w-0 justify-items-start gap-1 empty:hidden">
    {(!!query.data?.length || value) && <StreamerPicker compact label="Filter by streamer" value={value}
    choices={[{ value: '', label: 'All streamers' }]}
    onChange={(id) => {
      const next = new URLSearchParams(params)
      if (id) next.set(profileQueryParam, id)
      else next.delete(profileQueryParam)
      setParams(next, { replace: true })
    }} />}
    <ReadNotice query={query} what="streamer filters" />
  </div>
}
