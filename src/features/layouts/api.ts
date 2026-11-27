import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError, retryAfter, deleteJson, postJson, readJson } from '../../shared/api'

const layoutsPath = '/v1/layouts'
const identifier = z.string().min(1)
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const pixel = z.number().int().nonnegative()
const share = z.number().min(0).max(1)

export const canvasWidth = 1080
export const canvasHeight = 1920
export const maximumPanels = 4
export const minimumPanelSide = 64
export const maximumBorder = 24
export const minimumBandHeight = 40
export const maximumBandHeight = 400
export const minimumCaptionY = 200
export const maximumCaptionY = 1800
export const minimumCaptionX = 200
export const maximumCaptionX = 880
export const minimumRegionSide = 0.03
export const maximumNameLength = 80

const rectangle = z.object({ x: share, y: share, width: share, height: share })
const panel = z.object({
  source: z.enum(['gameplay', 'webcam', 'region']),
  region: rectangle.nullish(),
  frame: z.object({ x: pixel, y: pixel, width: pixel, height: pixel }),
  fit: z.enum(['cover', 'contain']).default('cover'),
  border: z.object({ width: pixel, color: colour }).nullish(),
})
// What title and captions share, after CSS and Figma text properties.
const textStyle = z.object({
  font: z.string(),
  size: z.number().int(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  opacity: z.number().int().optional(),
  letter_spacing: z.number().int().optional(),
  case: z.enum(['as_written', 'upper', 'lower']).optional(),
  stroke_color: colour.optional(),
  shadow_color: colour.optional(),
  shadow_opacity: z.number().int().optional(),
})
export const layoutSpec = z.object({
  version: z.literal(1).default(1),
  background: z.object({ kind: z.enum(['blur', 'fill', 'color']), color: colour.nullish() }),
  panels: z.array(panel).min(1).max(maximumPanels),
  band: z.object({ y: pixel, height: pixel, color: colour }).nullish(),
  captions: z.object({ centre_y: pixel, centre_x: pixel.optional() }),
  // Layouts saved before fonts or styling existed leave these out; the backend fills in its defaults.
  typography: z.object({
    title: textStyle.extend({
      color: colour.nullish(),
      stroke_width: z.number().int().nullish(),
      shadow_offset: z.number().int().nullish(),
      align: z.enum(['left', 'center', 'right']).optional(),
    }),
    captions: textStyle.extend({
      color: colour.optional(),
      highlight: colour.optional(),
      stroke_width: z.number().int().optional(),
      shadow_offset: z.number().int().optional(),
    }),
  }).optional(),
})
const savedLayout = z.object({ id: identifier, name: z.string(), spec: layoutSpec, created_at: z.string(), updated_at: z.string() })

export type NormalizedRectangle = z.infer<typeof rectangle>
export type LayoutPanel = z.infer<typeof panel>
export type LayoutSpec = z.infer<typeof layoutSpec>
export type SavedLayout = z.infer<typeof savedLayout>

const layoutUrl = (id: string) => `${layoutsPath}/${encodeURIComponent(id)}`

export const layoutsQuery = queryOptions({
  queryKey: ['layouts', 'list'],
  queryFn: ({ signal }) => readJson(layoutsPath, z.array(savedLayout), signal),
})

export function layoutQuery(id: string) {
  return queryOptions({
    queryKey: ['layouts', 'detail', id],
    queryFn: ({ signal }) => readJson(layoutUrl(id), savedLayout, signal),
  })
}

export function createLayout(name: string, spec: LayoutSpec) {
  return postJson(layoutsPath, savedLayout, { name, spec })
}

export function updateLayout(id: string, name: string, spec: LayoutSpec) {
  return postJson(layoutUrl(id), savedLayout, { name, spec })
}

export function deleteLayout(id: string) {
  return deleteJson(layoutUrl(id), z.object({ id: identifier, deleted: z.literal(true) }))
}

// Recordings to preview a layout on, and each one's webcam box. Kept here, small, so the layouts feature does not
// depend on recordings, which shows the layout picker.
const previewRecording = z.object({ id: identifier, name: z.string().nullish(), creator: z.string().nullish(), url: z.string() })
const previewRecordingCount = 10
export type PreviewRecording = z.infer<typeof previewRecording>

export const previewRecordingsQuery = queryOptions({
  queryKey: ['scans', 'layout-preview'],
  queryFn: ({ signal }) => readJson(`/v1/scans?limit=${previewRecordingCount}`, z.array(previewRecording), signal),
})

export function previewWebcamQuery(scanId: string) {
  return queryOptions({
    queryKey: ['scans', 'layout-preview', scanId],
    queryFn: ({ signal }) => readJson(`/v1/scans/${encodeURIComponent(scanId)}`,
      z.object({ webcam_box: rectangle.nullish(), webcam_preview_artifact_id: z.string().nullish() }), signal),
  })
}

// Where the streamer's camera sits in the backend's sample stream frame, shown when a recording has no footage yet.
export const sampleFrameWebcam: NormalizedRectangle = { x: 0.75, y: 0.05, width: 0.225, height: 0.3 }

// The untouched source frame the editor draws panels over: a recording's newest clip footage, or the sample frame.
export function sourceFrameUrl(scanId: string | undefined, atMs: number) {
  const params = new URLSearchParams({ at_ms: String(Math.max(0, Math.round(atMs))) })
  if (scanId) params.set('scan_id', scanId)
  return `${layoutsPath}/frame?${params}`
}

// The backend's exact render of one frame, returned as an object URL the caller revokes.
export async function renderPreview(spec: LayoutSpec, scanId: string | undefined, atMs: number) {
  const response = await fetch(`${layoutsPath}/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spec, scan_id: scanId ?? null, at_ms: Math.max(0, Math.round(atMs)) }),
  })
  if (!response.ok) throw new ApiError(response.status, undefined, `${layoutsPath}/preview`, retryAfter(response))
  return URL.createObjectURL(await response.blob())
}
