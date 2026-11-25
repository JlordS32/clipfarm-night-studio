import { useEffect } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'

export const defaultFont = 'archivo-black'
export const minimumTitleSize = 28
export const maximumTitleSize = 120
export const defaultTitleSize = 58
export const minimumCaptionSize = 40
export const maximumCaptionSize = 140
export const defaultCaptionSize = 84

const fontList = z.object({
  default: z.string(),
  fonts: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), name: z.string() })),
})
export type ClipFont = z.infer<typeof fontList>['fonts'][number]

const fontsQuery = queryOptions({
  queryKey: ['layout-fonts'],
  queryFn: ({ signal }) => readJson('/v1/layouts/fonts', fontList, signal),
  staleTime: Infinity,
})

// The CSS family the editor draws a bundled font with; the font's own name could clash with an installed font.
export function fontFamily(fontId: string | undefined) {
  return `clipfarm-${fontId ?? defaultFont}, 'Arial Black', Arial, sans-serif`
}

const registered = new Set<string>()

// The bundled clip fonts, each loaded into the page from the backend so the editor shows text as clips will.
export function useClipFonts() {
  const query = useQuery(fontsQuery)
  const fonts = query.data?.fonts
  useEffect(() => {
    for (const font of fonts ?? []) {
      if (registered.has(font.id)) continue
      registered.add(font.id)
      const face = new FontFace(`clipfarm-${font.id}`, `url(/v1/layouts/fonts/${encodeURIComponent(font.id)})`)
      document.fonts.add(face)
      void face.load().catch(() => registered.delete(font.id))
    }
  }, [fonts])
  return { fonts: fonts ?? [], status: query }
}
