import { useSearchParams } from 'react-router'
import { profileQueryParam } from './api'

export function useProfileFilter() {
  const [params] = useSearchParams()
  return params.get(profileQueryParam)
}
