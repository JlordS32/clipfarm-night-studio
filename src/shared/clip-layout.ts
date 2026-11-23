import { z } from 'zod'

export const clipLayoutPreference = z.enum(['auto', 'stack', 'react', 'fill', 'blur'])
export type ClipLayoutPreference = z.infer<typeof clipLayoutPreference>

export const layoutNames: Record<string, string> = {
  auto: 'Let the editor choose',
  stack: 'Facecam + title + gameplay',
  react: 'Facecam + gameplay',
  fill: 'Gameplay crop',
  blur: 'Blurred background',
}
export const layoutOptions = clipLayoutPreference.options.map(value => ({ value, label: layoutNames[value] }))
export const layoutFallbackHint = 'Facecam layouts use Gameplay crop when there is no usable webcam framing.'
