import { useQuery } from '@tanstack/react-query'
import { customLayoutValue, layoutOptions } from '../../shared/clip-layout'
import { layoutsQuery } from './api'

// The built-in layouts followed by the owner's saved ones, for every layout picker.
export function useLayoutOptions() {
  const layouts = useQuery(layoutsQuery)
  return [
    ...layoutOptions,
    ...(layouts.data ?? []).map((layout) => ({ value: customLayoutValue(layout.id), label: `Custom · ${layout.name}` })),
  ]
}
