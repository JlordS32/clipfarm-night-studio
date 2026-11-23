import {
  canvasHeight, canvasWidth, maximumCaptionX, maximumCaptionY, minimumCaptionX, minimumCaptionY, minimumPanelSide,
  type LayoutPanel, type LayoutSpec, type NormalizedRectangle,
} from './api'

export type Frame = LayoutPanel['frame']
export type Size = { width: number; height: number }
const pixelAlignment = 2
const wholeSource: NormalizedRectangle = { x: 0, y: 0, width: 1, height: 1 }

// Every position the renderer accepts is an even pixel on the canvas.
export const even = (value: number) => Math.round(value / pixelAlignment) * pixelAlignment

// Keeps a moved or resized frame on the canvas, at least the minimum size, in even pixels.
export function clampFrame(frame: Frame): Frame {
  const width = Math.min(canvasWidth, Math.max(minimumPanelSide, even(frame.width)))
  const height = Math.min(canvasHeight, Math.max(minimumPanelSide, even(frame.height)))
  return {
    x: Math.min(canvasWidth - width, Math.max(0, even(frame.x))),
    y: Math.min(canvasHeight - height, Math.max(0, even(frame.y))),
    width,
    height,
  }
}

// The part of the source a panel shows: the whole picture, the drawn region, or the recording's webcam box.
// Undefined means a webcam panel with no known box, drawn as a placeholder.
export function panelSource(panel: LayoutPanel, webcam: NormalizedRectangle | undefined) {
  if (panel.source === 'gameplay') return wholeSource
  if (panel.source === 'region') return panel.region ?? wholeSource
  return webcam
}

// Where the source picture sits inside a panel drawn at `scale` screen pixels per canvas pixel, matching the
// renderer: `cover` scales the crop to fill the frame and trims the overflow evenly, `contain` fits it whole and
// centres it. Returns the visible box inside the frame and the full source image's size and offset inside it.
export function panelPicture(panel: LayoutPanel, crop: NormalizedRectangle, source: Size, scale: number) {
  const frameWidth = panel.frame.width * scale
  const frameHeight = panel.frame.height * scale
  const cropWidth = crop.width * source.width
  const cropHeight = crop.height * source.height
  const fitScale = panel.fit === 'cover'
    ? Math.max(frameWidth / cropWidth, frameHeight / cropHeight)
    : Math.min(frameWidth / cropWidth, frameHeight / cropHeight)
  const box = panel.fit === 'cover'
    ? { left: 0, top: 0, width: frameWidth, height: frameHeight }
    : {
        left: (frameWidth - cropWidth * fitScale) / 2,
        top: (frameHeight - cropHeight * fitScale) / 2,
        width: cropWidth * fitScale,
        height: cropHeight * fitScale,
      }
  const image = {
    width: source.width * fitScale,
    height: source.height * fitScale,
    left: -crop.x * source.width * fitScale - (panel.fit === 'cover' ? (cropWidth * fitScale - frameWidth) / 2 : 0),
    top: -crop.y * source.height * fitScale - (panel.fit === 'cover' ? (cropHeight * fitScale - frameHeight) / 2 : 0),
  }
  return { box, image }
}

// Problems that would stop the backend accepting the layout, in plain words, so Save can explain itself.
export function layoutProblems(spec: LayoutSpec, name: string) {
  const problems: string[] = []
  if (!name.trim()) problems.push('Give the layout a name.')
  if (spec.panels.length === 0) problems.push('Add at least one panel.')
  if (spec.panels.some((panel) => panel.source === 'region' && !panel.region)) problems.push('Draw the region for each region panel.')
  if (spec.background.kind === 'color' && !spec.background.color) problems.push('Choose a background colour.')
  return problems
}

// Captions are centred on a point; older layouts without a horizontal centre keep them in the middle.
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function captionCentre(spec: LayoutSpec) {
  return { x: spec.captions.centre_x ?? canvasWidth / 2, y: spec.captions.centre_y }
}

export function placeCaptions(spec: LayoutSpec, x: number, y: number): LayoutSpec {
  return { ...spec, captions: {
    centre_x: clamp(even(x), minimumCaptionX, maximumCaptionX),
    centre_y: clamp(even(y), minimumCaptionY, maximumCaptionY),
  } }
}
