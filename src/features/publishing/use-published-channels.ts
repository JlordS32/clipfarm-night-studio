import { useQuery } from '@tanstack/react-query'
import { publicationsQuery } from './api'

// The channels a clip is published on, for warnings that deleting it here leaves it on YouTube.
export function usePublishedChannels(runId: string) {
  const { data } = useQuery(publicationsQuery(runId))
  return [...new Set((data ?? []).filter((item) => item.state === 'published').map((item) => item.channel_title ?? 'YouTube'))]
}
