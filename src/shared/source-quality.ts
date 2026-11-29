import { z } from 'zod'

// The tallest picture a recording is fetched at. Clips are 1080x1920, so a taller source keeps the 9:16 crop of
// 16:9 gameplay sharp, at the cost of bigger downloads and longer renders.
export const sourceQuality = z.union([z.literal(720), z.literal(1080), z.literal(1440), z.literal(2160)])
export type SourceQuality = z.infer<typeof sourceQuality>
export const defaultSourceQuality: SourceQuality = 1080

export const sourceQualityOptions = [
  { value: '720', label: '720p' },
  { value: '1080', label: '1080p' },
  { value: '1440', label: '1440p' },
  { value: '2160', label: '4K' },
]

export const sourceQualityHint = 'Clips are cut from a 16:9 picture into 9:16, so a taller source keeps gameplay sharper. 1440p and 4K take longer to download and render.'

export function readSourceQuality(value: string): SourceQuality {
  return sourceQuality.safeParse(Number(value)).data ?? defaultSourceQuality
}
