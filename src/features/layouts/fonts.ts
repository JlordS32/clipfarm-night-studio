import { useEffect } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postFile, readJson } from '../../shared/api'

export const defaultFont = 'archivo-black'
export const minimumTitleSize = 28
export const maximumTitleSize = 120
export const defaultTitleSize = 58
export const minimumCaptionSize = 40
export const maximumCaptionSize = 140
export const defaultCaptionSize = 84

const clipFont = z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), name: z.string(), custom: z.boolean().optional() })
const fontList = z.object({
  default: z.string(),
  fonts: z.array(clipFont),
})
export type ClipFont = z.infer<typeof clipFont>
export const maximumFontBytes = 8 * 1024 * 1024
export const fontFileTypes = '.ttf,.otf,font/ttf,font/otf'

export const fontsQuery = queryOptions({
  queryKey: ['layout-fonts'],
  queryFn: ({ signal }) => readJson('/v1/layouts/fonts', fontList, signal),
  staleTime: Infinity,
})

// Kept on this computer by the backend, checked as a font first.
export function uploadFont(file: File) {
  return postFile('/v1/layouts/fonts', clipFont, file)
}

export function deleteFont(id: string) {
  return deleteJson(`/v1/layouts/fonts/${encodeURIComponent(id)}`, z.object({ id: z.string(), deleted: z.boolean() }))
}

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
