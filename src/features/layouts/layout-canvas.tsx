import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { canvasHeight, canvasWidth, type LayoutPanel, type LayoutSpec, type NormalizedRectangle } from './api'
import { resolvedTypography, textCss } from './text-style'
import { captionCentre, clamp, clampFrame, even, panelPicture, panelSource, placeCaptions, type Frame, type Size } from './geometry'

const nudge = 2
const largeNudge = 20
const sampleCaption = 'SAMPLE CAPTION'
const sampleTitle = 'Clip title goes here'
// The renderer blurs the background with a 24-pixel box blur; the browser's blur reads similar at this radius.
const backgroundBlurPx = 24

// What the editor has selected: a panel by its index, the caption group or the title band.
export type Selection = number | 'captions' | 'band' | undefined

type Drag = { kind: 'move' | 'resize'; index: number; startX: number; startY: number; frame: Frame }
  | { kind: 'band'; startY: number; value: number }
  | { kind: 'captions'; startX: number; startY: number; x: number; y: number }

function PanelPicture({ panel, frameUrl, source, webcam, scale }: {
  panel: LayoutPanel; frameUrl: string; source: Size | undefined; webcam: NormalizedRectangle | undefined; scale: number
}) {
  const crop = panelSource(panel, webcam)
  const border = panel.border?.width ? `${panel.border.width * scale}px solid ${panel.border.color}` : undefined
  if (!crop || !source) {
    return <div className="layout-placeholder" style={{ outline: border }}>
      {panel.source === 'webcam' ? 'Webcam' : 'Loading frame'}
    </div>
  }
  const { box, image } = panelPicture(panel, crop, source, scale)
  return <div className="layout-picture" style={{ left: box.left, top: box.top, width: box.width, height: box.height, outline: border }}>
    <img src={frameUrl} alt="" draggable={false}
      style={{ left: image.left, top: image.top, width: image.width, height: image.height }} />
  </div>
}

// The layout drawn over a real source frame at screen size. Panels and the caption group drag anywhere, panels
// resize from their corner and the title band drags up and down. Positions snap to the renderer's even pixels.
// What the YouTube Shorts player draws over a video: the channel, title and description along the bottom 18%,
// the like/comment column in the right 12% of the lower half, and the top bar in the top 6%.
const shortsOverlay = [
  { label: 'YouTube covers this with the title and description', style: { left: 0, right: 0, bottom: 0, height: '18%' } },
  { label: 'YouTube covers this with its buttons', style: { right: 0, width: '12%', top: '45%', bottom: '18%' } },
  { label: 'YouTube covers this with its top bar', style: { left: 0, right: 0, top: 0, height: '6%' } },
]

export function LayoutCanvas({ spec, frameUrl, webcam, selected, onSelect, onChange, height }: {
  spec: LayoutSpec; frameUrl: string; webcam: NormalizedRectangle | undefined; selected: Selection
  onSelect: (selection: Selection) => void; onChange: (spec: LayoutSpec) => void; height: number
}) {
  const [source, setSource] = useState<Size>()
  const [failedFrame, setFailedFrame] = useState<string>()
  const drag = useRef<Drag | null>(null)
  const scale = height / canvasHeight
  const text = resolvedTypography(spec)
  const toCanvas = (pixels: number) => pixels / scale
  const caption = captionCentre(spec)

  function updatePanel(index: number, frame: Frame) {
    onChange({ ...spec, panels: spec.panels.map((panel, at) => at === index ? { ...panel, frame: clampFrame(frame) } : panel) })
  }

  function begin(event: PointerEvent<HTMLElement>, next: Drag) {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = next
  }

  function move(event: PointerEvent<HTMLElement>) {
    const current = drag.current
    if (!current) return
    const dy = toCanvas(event.clientY - current.startY)
    if (current.kind === 'band' && spec.band) {
      onChange({ ...spec, band: { ...spec.band, y: clamp(even(current.value + dy), 0, canvasHeight - spec.band.height) } })
    } else if (current.kind === 'captions') {
      onChange(placeCaptions(spec, current.x + toCanvas(event.clientX - current.startX), current.y + dy))
    } else if (current.kind === 'move' || current.kind === 'resize') {
      const dx = toCanvas(event.clientX - current.startX)
      const { frame } = current
      updatePanel(current.index, current.kind === 'move'
        ? { ...frame, x: frame.x + dx, y: frame.y + dy }
        : { ...frame, width: frame.width + dx, height: frame.height + dy })
    }
  }

  function arrowOffset(event: KeyboardEvent<HTMLElement>): [number, number] | undefined {
    const step = event.shiftKey ? largeNudge : nudge
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const offset = offsets[event.key]
    if (offset) event.preventDefault()
    return offset
  }

  const background = spec.background
  return (
    <div className="layout-canvas" style={{ width: canvasWidth * scale, height }}
      onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerDown={() => onSelect(undefined)}>
      <img className="layout-source-probe" src={frameUrl} alt="" aria-hidden="true"
        onLoad={(event) => {
          setFailedFrame(undefined)
          setSource({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
        }}
        onError={() => { setFailedFrame(frameUrl); setSource(undefined) }} />
      {failedFrame === frameUrl && <p role="status" className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-ground/90 p-2 text-center text-xs">
        Preview frame unavailable. Layout controls are still available.
      </p>}
      {background.kind === 'color' || failedFrame === frameUrl
        ? <div className="layout-background" style={{ background: background.color ?? '#000000' }} />
        : <img className="layout-background" src={frameUrl} alt="" draggable={false}
            style={background.kind === 'blur' ? { filter: `blur(${backgroundBlurPx * scale}px) brightness(0.92)` } : undefined} />}

      {spec.panels.map((panel, index) => <div key={index} className="layout-panel" role="button" tabIndex={0}
        aria-label={`Panel ${index + 1}: ${panel.source}`} aria-pressed={selected === index}
        style={{ left: panel.frame.x * scale, top: panel.frame.y * scale, width: panel.frame.width * scale, height: panel.frame.height * scale }}
        onPointerDown={(event) => {
          onSelect(index)
          begin(event, { kind: 'move', index, startX: event.clientX, startY: event.clientY, frame: panel.frame })
        }}
        onKeyDown={(event) => {
          const offset = arrowOffset(event)
          if (offset) updatePanel(index, { ...panel.frame, x: panel.frame.x + offset[0], y: panel.frame.y + offset[1] })
        }}>
        <PanelPicture panel={panel} frameUrl={frameUrl} source={source} webcam={webcam} scale={scale} />
        {selected === index && <span className="layout-resize" aria-hidden="true"
          onPointerDown={(event) => begin(event, { kind: 'resize', index, startX: event.clientX, startY: event.clientY, frame: panel.frame })} />}
      </div>)}

      {spec.band && <div className="layout-band" role="button" tabIndex={0} aria-label="Title band" aria-pressed={selected === 'band'}
        style={{ top: spec.band.y * scale, height: spec.band.height * scale, background: spec.band.color }}
        onPointerDown={(event) => {
          onSelect('band')
          if (spec.band) begin(event, { kind: 'band', startY: event.clientY, value: spec.band.y })
        }}
        onKeyDown={(event) => {
          const offset = arrowOffset(event)
          if (offset && spec.band) onChange({ ...spec, band: { ...spec.band, y: clamp(even(spec.band.y + offset[1]), 0, canvasHeight - spec.band.height) } })
        }}>
        <span style={{ ...textCss(text.title, scale, true, spec.band.color), width: '100%', padding: `0 ${60 * scale}px` }}>{sampleTitle}</span>
      </div>}

      <div className="layout-captions" role="button" tabIndex={0} aria-label="Captions" aria-pressed={selected === 'captions'}
        style={{ left: caption.x * scale, top: caption.y * scale }}
        onPointerDown={(event) => {
          onSelect('captions')
          begin(event, { kind: 'captions', startX: event.clientX, startY: event.clientY, x: caption.x, y: caption.y })
        }}
        onKeyDown={(event) => {
          const offset = arrowOffset(event)
          if (offset) onChange(placeCaptions(spec, caption.x + offset[0], caption.y + offset[1]))
        }}>
        <span style={textCss(text.captions, scale)}>
          {sampleCaption.split(' ').map((word, index) => <span key={word} style={{ display: 'inline', color: index === 0 ? text.captions.highlight : 'inherit' }}>
            {index ? ' ' : ''}{word}</span>)}
        </span>
      </div>
      {shortsOverlay.map((zone) => <div key={zone.label} className="layout-safe-zone" style={zone.style} title={zone.label} aria-hidden="true" />)}
    </div>
  )
}
