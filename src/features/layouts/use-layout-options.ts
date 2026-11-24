import { useQuery } from '@tanstack/react-query'
import { customLayoutValue, layoutOptions } from '../../shared/clip-layout'
import { layoutsQuery } from './api'

// The built-in layouts followed by the owner's saved ones, for every layout picker.
export function useLayoutOptions(selected?: string | null, enabled = true) {
  const layouts = useQuery({ ...layoutsQuery, enabled })
  const options = [
    ...layoutOptions,
    ...(layouts.data ?? []).map((layout) => ({ value: customLayoutValue(layout.id), label: `Custom · ${layout.name}` })),
  ]
  if (selected?.startsWith('custom:') && !options.some(option => option.value === selected)) {
    options.push({ value: selected, label: 'Saved custom layout' })
  }
  return { options, layouts }
}
