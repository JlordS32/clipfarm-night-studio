import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { canvasHeight, canvasWidth, type LayoutPanel, type LayoutSpec, type NormalizedRectangle } from './api'
import { clampFrame, even, panelPicture, panelSource, type Frame, type Size } from './geometry'

const nudge = 2
const largeNudge = 20
const sampleCaption = 'SAMPLE CAPTION'
const sampleTitle = 'Clip title goes here'
// The renderer blurs the background with a 24-pixel box blur; the browser's blur reads similar at this radius.
const backgroundBlurPx = 24

type Drag = { kind: 'move' | 'resize'; index: number; startX: number; startY: number; frame: Frame }
  | { kind: 'band' | 'captions'; startY: number; value: number }

function isDark(colour: string) {
  const [red, green, blue] = [1, 3, 5].map((index) => Number.parseInt(colour.slice(index, index + 2), 16) / 255)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.5
}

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

// The layout drawn over a real source frame at screen size. Panels drag to move and resize from their corner;
// the title band and caption line drag up and down. Positions snap to the renderer's even pixels.
export function LayoutCanvas({ spec, frameUrl, webcam, selected, onSelect, onChange, height }: {
  spec: LayoutSpec; frameUrl: string; webcam: NormalizedRectangle | undefined; selected: number | undefined
  onSelect: (index: number | undefined) => void; onChange: (spec: LayoutSpec) => void; height: number
}) {
  const [source, setSource] = useState<Size>()
  const drag = useRef<Drag | null>(null)
  const scale = height / canvasHeight
  const toCanvas = (pixels: number) => pixels / scale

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
      const y = Math.min(canvasHeight - spec.band.height, Math.max(0, even(current.value + dy)))
      onChange({ ...spec, band: { ...spec.band, y } })
    } else if (current.kind === 'captions') {
      onChange({ ...spec, captions: { centre_y: Math.min(1800, Math.max(200, even(current.value + dy))) } })
    } else if (current.kind === 'move' || current.kind === 'resize') {
      const dx = toCanvas(event.clientX - current.startX)
      const { frame } = current
      updatePanel(current.index, current.kind === 'move'
        ? { ...frame, x: frame.x + dx, y: frame.y + dy }
        : { ...frame, width: frame.width + dx, height: frame.height + dy })
    }
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>, index: number) {
    const step = event.shiftKey ? largeNudge : nudge
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const offset = offsets[event.key]
    if (!offset) return
    event.preventDefault()
    const frame = spec.panels[index].frame
    updatePanel(index, { ...frame, x: frame.x + offset[0], y: frame.y + offset[1] })
  }

  const background = spec.background
  return (
    <div className="layout-canvas" style={{ width: canvasWidth * scale, height }}
      onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerDown={() => onSelect(undefined)}>
      <img className="layout-source-probe" src={frameUrl} alt="" aria-hidden="true"
        onLoad={(event) => setSource({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      {background.kind === 'color'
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
        onKeyDown={(event) => keyboard(event, index)}>
        <PanelPicture panel={panel} frameUrl={frameUrl} source={source} webcam={webcam} scale={scale} />
        {selected === index && <span className="layout-resize" aria-hidden="true"
          onPointerDown={(event) => begin(event, { kind: 'resize', index, startX: event.clientX, startY: event.clientY, frame: panel.frame })} />}
      </div>)}

      {spec.band && <div className="layout-band" style={{ top: spec.band.y * scale, height: spec.band.height * scale, background: spec.band.color }}
        onPointerDown={(event) => spec.band && begin(event, { kind: 'band', startY: event.clientY, value: spec.band.y })}>
        <span style={{ color: isDark(spec.band.color) ? '#ffffff' : '#000000', fontSize: 58 * scale }}>{sampleTitle}</span>
      </div>}

      <div className="layout-captions" style={{ top: spec.captions.centre_y * scale }} role="slider"
        aria-label="Caption position" aria-valuemin={200} aria-valuemax={1800} aria-valuenow={spec.captions.centre_y} tabIndex={0}
        onPointerDown={(event) => begin(event, { kind: 'captions', startY: event.clientY, value: spec.captions.centre_y })}
        onKeyDown={(event) => {
          const step = event.key === 'ArrowUp' ? -largeNudge : event.key === 'ArrowDown' ? largeNudge : 0
          if (!step) return
          event.preventDefault()
          onChange({ ...spec, captions: { centre_y: Math.min(1800, Math.max(200, even(spec.captions.centre_y + step))) } })
        }}>
        <span className="layout-captions-line" aria-hidden="true" />
        <span className="layout-captions-text" style={{ fontSize: 84 * scale }}>{sampleCaption}</span>
      </div>
    </div>
  )
}
