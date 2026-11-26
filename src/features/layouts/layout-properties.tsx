import type { ReactNode } from 'react'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  canvasHeight, canvasWidth, maximumBandHeight, maximumBorder, maximumCaptionX, maximumCaptionY, minimumBandHeight,
  minimumCaptionX, minimumCaptionY, minimumPanelSide, type LayoutPanel, type LayoutSpec,
} from './api'
import { captionCentre, clampFrame, even, placeCaptions } from './geometry'
import {
  defaultCaptionSize, defaultFont, defaultTitleSize, fontFamily, maximumCaptionSize, maximumTitleSize,
  minimumCaptionSize, minimumTitleSize, useClipFonts,
} from './fonts'
import { sourceOptions } from './sources'

const fitOptions = [{ value: 'cover', label: 'Fill the frame (crop)' }, { value: 'contain', label: 'Fit it whole' }]
const backgroundOptions = [
  { value: 'blur', label: 'Blurred gameplay' }, { value: 'fill', label: 'Gameplay' }, { value: 'color', label: 'Solid colour' },
]
const frameFields = [
  { key: 'x', label: 'Left' }, { key: 'y', label: 'Top' }, { key: 'width', label: 'Width' }, { key: 'height', label: 'Height' },
] as const
const defaultBand = { y: 700, height: 180, color: '#ffffff' }
const defaultBackgroundColour = '#101014'
const defaultBorderColour = '#ffffff'

type SpecChange = (spec: LayoutSpec) => void

function NumberField({ label, value, min, max, step = 2, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void
}) {
  return <label className="grid gap-1 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <Input type="number" inputMode="numeric" min={min} max={max} step={step} value={value}
      onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(next) }} />
  </label>
}

function ColourField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="flex items-center gap-2 text-sm">
    <input type="color" className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent" value={value} aria-label={label}
      onChange={(event) => onChange(event.target.value)} />
    <span className="text-muted-foreground">{label}</span>
  </label>
}

// One group of controls in the inspector, separated from the next by space rather than a box.
function Group({ id, title, actions, children }: { id: string; title: string; actions?: ReactNode; children: ReactNode }) {
  return <section className="layout-group" aria-labelledby={id}>
    <header>
      <h2 id={id}>{title}</h2>
      {actions}
    </header>
    {children}
  </section>
}

export function PanelProperties({ panel, index, count, onChange, onPickRegion, onMove, onRemove }: {
  panel: LayoutPanel; index: number; count: number; onChange: (changes: Partial<LayoutPanel>) => void
  onPickRegion: () => void; onMove: (offset: number) => void; onRemove: () => void
}) {
  return <>
    <Group id="layout-panel" title={`Panel ${index + 1} of ${count}`}>
      <div className="grid gap-3">
        <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Shows</span>
          <Select aria-label="Panel source" className="mt-0" value={panel.source} options={sourceOptions}
            onChange={(value) => {
              const source = value as LayoutPanel['source']
              onChange({ source, region: source === 'region' ? panel.region : null })
              if (source === 'region' && !panel.region) onPickRegion()
            }} />
        </label>
        {panel.source === 'region' && <Button className="justify-self-start" variant="outline" size="sm" type="button"
          onClick={onPickRegion}>{panel.region ? 'Redraw region' : 'Draw region'}</Button>}
        <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Fit</span>
          <Select aria-label="Panel fit" className="mt-0" value={panel.fit} options={fitOptions}
            onChange={(value) => onChange({ fit: value as LayoutPanel['fit'] })} />
        </label>
      </div>
    </Group>

    <Group id="layout-panel-position" title="Position and size">
      <div className="grid grid-cols-2 gap-3">
        {frameFields.map(({ key, label }) => <NumberField key={key} label={label} value={panel.frame[key]}
          min={key === 'width' || key === 'height' ? minimumPanelSide : 0}
          max={key === 'x' || key === 'width' ? canvasWidth : canvasHeight}
          onChange={(value) => onChange({ frame: clampFrame({ ...panel.frame, [key]: value }) })} />)}
      </div>
    </Group>

    <Group id="layout-panel-border" title="Border">
      <div className="flex flex-wrap items-end gap-4">
        <NumberField label="Border width" value={panel.border?.width ?? 0} min={0} max={maximumBorder}
          onChange={(value) => onChange({ border: { width: Math.min(maximumBorder, Math.max(0, even(value))), color: panel.border?.color ?? defaultBorderColour } })} />
        {(panel.border?.width ?? 0) > 0 && <ColourField label="Border colour" value={panel.border?.color ?? defaultBorderColour}
          onChange={(color) => onChange({ border: { width: panel.border?.width ?? 0, color } })} />}
      </div>
    </Group>

    <Group id="layout-panel-order" title="Stacking">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" type="button" disabled={index === count - 1} onClick={() => onMove(1)}>Bring forward</Button>
        <Button size="sm" variant="outline" type="button" disabled={index === 0} onClick={() => onMove(-1)}>Send back</Button>
        <Button size="sm" variant="ghost" type="button" disabled={count === 1} onClick={onRemove}>Remove panel</Button>
      </div>
    </Group>
  </>
}

export function CaptionProperties({ spec, onChange }: { spec: LayoutSpec; onChange: SpecChange }) {
  const caption = captionCentre(spec)
  return <Group id="layout-captions" title="Captions" actions={
    <Button size="sm" variant="ghost" type="button" disabled={caption.x === canvasWidth / 2}
      onClick={() => onChange(placeCaptions(spec, canvasWidth / 2, caption.y))}>Centre across</Button>}>
    <p className="text-sm text-muted-foreground">Spoken captions are centred on this point. Drag them on the frame or set it here.</p>
    <div className="grid grid-cols-2 gap-3">
      <NumberField label="Caption across" value={caption.x} min={minimumCaptionX} max={maximumCaptionX}
        onChange={(value) => onChange(placeCaptions(spec, value, caption.y))} />
      <NumberField label="Caption down" value={caption.y} min={minimumCaptionY} max={maximumCaptionY}
        onChange={(value) => onChange(placeCaptions(spec, caption.x, value))} />
    </div>
  </Group>
}

export function BandProperties({ band, spec, onChange }: { band: NonNullable<LayoutSpec['band']>; spec: LayoutSpec; onChange: SpecChange }) {
  return <Group id="layout-band" title="Title band">
    <p className="text-sm text-muted-foreground">The clip's title is set in this band, in white on a dark band and black on a light one.</p>
    <div className="grid grid-cols-2 gap-3">
      <NumberField label="Band top" value={band.y} min={0} max={canvasHeight - band.height}
        onChange={(value) => onChange({ ...spec, band: { ...band, y: Math.min(canvasHeight - band.height, Math.max(0, even(value))) } })} />
      <NumberField label="Band height" value={band.height} min={minimumBandHeight} max={maximumBandHeight}
        onChange={(value) => onChange({ ...spec, band: { ...band, height: Math.min(maximumBandHeight, Math.max(minimumBandHeight, even(value))) } })} />
    </div>
    <ColourField label="Band colour" value={band.color} onChange={(color) => onChange({ ...spec, band: { ...band, color } })} />
  </Group>
}

export function FrameProperties({ spec, onChange, onBandToggled }: { spec: LayoutSpec; onChange: SpecChange; onBandToggled: (on: boolean) => void }) {
  return <>
    <Group id="layout-background" title="Background">
      <p className="text-sm text-muted-foreground">Shows wherever no panel covers the frame.</p>
      <Select aria-label="Background" className="mt-0" value={spec.background.kind} options={backgroundOptions}
        onChange={(value) => {
          const kind = value as LayoutSpec['background']['kind']
          onChange({ ...spec, background: kind === 'color' ? { kind, color: spec.background.color ?? defaultBackgroundColour } : { kind } })
        }} />
      {spec.background.kind === 'color' && <ColourField label="Background colour" value={spec.background.color ?? defaultBackgroundColour}
        onChange={(color) => onChange({ ...spec, background: { kind: 'color', color } })} />}
    </Group>
    <Group id="layout-band-toggle" title="Title band">
      <label className="flex items-center justify-between gap-4 text-sm">
        <span className="text-muted-foreground">A solid band carrying the clip's title.</span>
        <Switch aria-label="Title band" checked={Boolean(spec.band)} onCheckedChange={(on) => {
          onChange({ ...spec, band: on ? defaultBand : null })
          onBandToggled(on)
        }} />
      </label>
    </Group>
  </>
}

type Typography = NonNullable<LayoutSpec['typography']>
const defaultTypography: Typography = {
  title: { font: defaultFont, size: defaultTitleSize },
  captions: { font: defaultFont, size: defaultCaptionSize },
}
const textRows = [
  { key: 'title', label: 'Title', min: minimumTitleSize, max: maximumTitleSize, sample: 'Your clip title' },
  { key: 'captions', label: 'Captions', min: minimumCaptionSize, max: maximumCaptionSize, sample: 'WHAT A LANDING' },
] as const

// Fonts and sizes for the clip title and spoken captions, each shown in its own face.
export function TextProperties({ spec, onChange }: { spec: LayoutSpec; onChange: SpecChange }) {
  const { fonts } = useClipFonts()
  const typography = spec.typography ?? defaultTypography
  const options = fonts.map((font) => ({ value: font.id, label: font.name }))
  function change(key: keyof Typography, style: Partial<Typography[keyof Typography]>) {
    onChange({ ...spec, typography: { ...typography, [key]: { ...typography[key], ...style } } })
  }
  return <>
    {textRows.map((row) => <Group key={row.key} id={`layout-text-${row.key}`} title={row.label}>
      <p className="layout-font-sample" style={{ fontFamily: fontFamily(typography[row.key].font) }}>{row.sample}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-3">
        <label className="grid gap-1 text-sm"><span className="text-muted-foreground">{row.label} font</span>
          <Select aria-label={`${row.label} font`} className="mt-0" value={typography[row.key].font}
            options={options.length ? options : [{ value: typography[row.key].font, label: 'Loading fonts…' }]}
            onChange={(font) => change(row.key, { font })} />
        </label>
        <NumberField label={`${row.label} size`} value={typography[row.key].size} min={row.min} max={row.max}
          onChange={(size) => change(row.key, { size: Math.min(row.max, Math.max(row.min, Math.round(size))) })} />
      </div>
    </Group>)}
    <p className="text-sm text-muted-foreground">Bundled fonts, so every machine renders clips the same. A title too long for its band shrinks to fit.</p>
  </>
}
