import { z } from 'zod'

const builtInLayout = z.enum(['auto', 'stack', 'react', 'fill', 'blur'])
// A saved custom layout is chosen as `custom:<layout id>`.
export const customLayoutPreference = z.string().regex(/^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
export const clipLayoutPreference = z.union([builtInLayout, customLayoutPreference])
export type ClipLayoutPreference = z.infer<typeof clipLayoutPreference>

export const layoutNames: Record<string, string> = {
  auto: 'Let the editor choose',
  stack: 'Facecam + title + gameplay',
  react: 'Facecam + gameplay',
  fill: 'Gameplay crop',
  blur: 'Blurred background',
}
export const layoutOptions = builtInLayout.options.map(value => ({ value, label: layoutNames[value] }))
export const layoutFallbackHint = 'Facecam layouts use Gameplay crop when there is no usable webcam framing.'
export const customLayoutValue = (id: string) => `custom:${id}`
