import { useEffect, useState, useSyncExternalStore } from 'react'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { CommandError, QueryError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { busyRetryDelay, retryWhenBusy } from '../../shared/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  canvasHeight, canvasWidth, createLayout, deleteLayout, layoutQuery, maximumBandHeight, maximumBorder, maximumCaptionX, maximumCaptionY,
  maximumNameLength, maximumPanels, minimumBandHeight, minimumCaptionX, minimumCaptionY, minimumPanelSide, previewRecordingsQuery,
  previewWebcamQuery, renderPreview, sourceFrameUrl, updateLayout, type LayoutPanel, type LayoutSpec,
} from './api'
import { captionCentre, clampFrame, even, layoutProblems, placeCaptions } from './geometry'
import {
  defaultCaptionSize, defaultFont, defaultTitleSize, fontFamily, maximumCaptionSize, maximumTitleSize,
  minimumCaptionSize, minimumTitleSize, useClipFonts,
} from './fonts'
import { LayoutCanvas, type Selection } from './layout-canvas'
import { layoutPresets } from './presets'
import { RegionPicker } from './region-picker'

const canvasDisplayHeight = 640
const compactCanvasHeight = 360
const compactEditor = '(width < 64rem)'

function subscribeToCompactEditor(onChange: () => void) {
  const query = window.matchMedia(compactEditor)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const isCompactEditor = () => window.matchMedia(compactEditor).matches
const defaultFrameMs = 1000
const frameStepMs = 5000
const sourceOptions = [
  { value: 'gameplay', label: 'Gameplay' }, { value: 'webcam', label: 'Webcam' }, { value: 'region', label: 'Part of the stream' },
]
const fitOptions = [{ value: 'cover', label: 'Fill the frame (crop)' }, { value: 'contain', label: 'Fit it whole' }]
const backgroundOptions = [
  { value: 'blur', label: 'Blurred gameplay' }, { value: 'fill', label: 'Gameplay' }, { value: 'color', label: 'Solid colour' },
]
const newPanelFrame = { x: 340, y: 760, width: 400, height: 400 }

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
function TextSection({ spec, onChange }: { spec: LayoutSpec; onChange: (spec: LayoutSpec) => void }) {
  const { fonts } = useClipFonts()
  const typography = spec.typography ?? defaultTypography
  const options = fonts.map((font) => ({ value: font.id, label: font.name }))
  function change(key: keyof Typography, style: Partial<Typography[keyof Typography]>) {
    onChange({ ...spec, typography: { ...typography, [key]: { ...typography[key], ...style } } })
  }
  return <section className="panel grid gap-3" aria-labelledby="layout-text">
    <h2 id="layout-text" className="font-medium">Text</h2>
    <p className="text-sm text-muted-foreground">Bundled fonts, so every machine renders clips the same. A title too long for its band shrinks to fit.</p>
    {textRows.map((row) => <div key={row.key} className="grid gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-44 gap-1 text-sm"><span className="text-muted-foreground">{row.label} font</span>
          <Select aria-label={`${row.label} font`} className="mt-0" value={typography[row.key].font}
            options={options.length ? options : [{ value: typography[row.key].font, label: 'Loading fonts…' }]}
            onChange={(font) => change(row.key, { font })} />
        </label>
        <NumberField label={`${row.label} size`} value={typography[row.key].size} min={row.min} max={row.max}
          onChange={(size) => change(row.key, { size: Math.min(row.max, Math.max(row.min, Math.round(size))) })} />
      </div>
      <p className="layout-font-sample" style={{ fontFamily: fontFamily(typography[row.key].font) }}>{row.sample}</p>
    </div>)}
  </section>
}

export function LayoutEditorPage() {
  const { layoutId } = useParams()
  const saved = useQuery({ ...layoutQuery(layoutId ?? ''), enabled: Boolean(layoutId) })
  if (layoutId && !saved.data) {
    return <section className="grid gap-4">
      <Link className="text-sm text-muted-foreground hover:text-ink" to="/layouts">← Layouts</Link>
      {saved.isPending && <Loading label="Loading layout…"><SkeletonRows count={4} className="rounded-lg border border-line bg-panel" /></Loading>}
      <QueryError query={saved} what="this layout" />
    </section>
  }
  return <LayoutEditor key={layoutId ?? 'new'} layoutId={layoutId} initialName={saved.data?.name ?? ''}
    initialSpec={saved.data?.spec ?? layoutPresets[0].spec} />
}

function LayoutEditor({ layoutId, initialName, initialSpec }: { layoutId?: string; initialName: string; initialSpec: LayoutSpec }) {
  const compact = useSyncExternalStore(subscribeToCompactEditor, isCompactEditor)
  const [name, setName] = useState(initialName)
  const [spec, setSpec] = useState<LayoutSpec>(initialSpec)
  const [selected, setSelected] = useState<Selection>(0)
  const [scanId, setScanId] = useState<string>()
  const [frameMs, setFrameMs] = useState(defaultFrameMs)
  const [pickingRegion, setPickingRegion] = useState(false)
  const [preview, setPreview] = useState<string>()
  const [failedPreview, setFailedPreview] = useState<string>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const navigate = useNavigate()
  const recordings = useQuery(previewRecordingsQuery)
  const recording = useQuery({ ...previewWebcamQuery(scanId ?? ''), enabled: Boolean(scanId) })
  const webcam = recording.data?.webcam_box ?? undefined
  const frameUrl = sourceFrameUrl(scanId, frameMs)
  const panelIndex = typeof selected === 'number' ? selected : undefined
  const panel = panelIndex === undefined ? undefined : spec.panels[panelIndex]
  const caption = captionCentre(spec)
  const problems = layoutProblems(spec, name)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const save = useMutation({
    mutationFn: () => layoutId ? updateLayout(layoutId, name.trim(), spec) : createLayout(name.trim(), spec),
    onSuccess: (layout) => {
      notify({ text: 'Layout saved' })
      void cache.invalidateQueries({ queryKey: ['layouts'] })
      if (!layoutId) void navigate(`/layouts/${encodeURIComponent(layout.id)}`, { replace: true })
    },
  })
  const remove = useMutation({
    mutationFn: () => deleteLayout(layoutId ?? ''),
    onSuccess: () => {
      notify({ text: 'Layout deleted' })
      void cache.invalidateQueries({ queryKey: ['layouts'] })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void cache.invalidateQueries({ queryKey: ['settings'] })
      void navigate('/layouts', { replace: true })
    },
  })
  const exact = useMutation({
    mutationFn: () => renderPreview(spec, scanId, frameMs),
    onSuccess: setPreview,
    retry: retryWhenBusy,
    retryDelay: busyRetryDelay,
  })

  function changePanel(index: number, changes: Partial<LayoutPanel>) {
    setSpec({ ...spec, panels: spec.panels.map((item, at) => at === index ? { ...item, ...changes } : item) })
  }

  function movePanel(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= spec.panels.length) return
    const panels = [...spec.panels]
    ;[panels[index], panels[target]] = [panels[target], panels[index]]
    setSpec({ ...spec, panels })
    setSelected(target)
  }

  const recordingOptions = [
    { value: '', label: 'Test card' },
    ...(recordings.data ?? []).map((item) => ({ value: item.id, label: item.name || item.creator || item.url })),
  ]
  const presets = !layoutId && <section className="panel grid gap-2" aria-labelledby="layout-start">
    <h2 id="layout-start" className="font-medium">Start from</h2>
    <div className="flex flex-wrap gap-2">
      {layoutPresets.map((preset) => <Button key={preset.id} variant="outline" size="sm" type="button"
        onClick={() => { setSpec(preset.spec); setSelected(0) }}>{preset.name}</Button>)}
    </div>
  </section>
  const layerActions = panelIndex !== undefined && <div className="flex flex-wrap gap-1">
    <Button size="sm" variant="ghost" type="button" disabled={panelIndex === 0} onClick={() => movePanel(panelIndex, -1)}>Send back</Button>
    <Button size="sm" variant="ghost" type="button" disabled={panelIndex === spec.panels.length - 1} onClick={() => movePanel(panelIndex, 1)}>Bring forward</Button>
    <Button size="sm" variant="ghost" type="button" disabled={spec.panels.length === 1} onClick={() => {
      setSpec({ ...spec, panels: spec.panels.filter((_, at) => at !== panelIndex) })
      setSelected(undefined)
    }}>Remove</Button>
  </div>
  const layers = <section className="panel grid gap-2" aria-labelledby="layout-layers">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="layout-layers" className="font-medium">Layers</h2>
      <Button size="sm" variant="outline" type="button" disabled={spec.panels.length >= maximumPanels} onClick={() => {
        setSpec({ ...spec, panels: [...spec.panels, { source: 'gameplay', frame: newPanelFrame, fit: 'cover' }] })
        setSelected(spec.panels.length)
      }}>Add panel</Button>
    </div>
    <div className="layout-layers">
      {spec.panels.map((item, index) => <button key={index} type="button" aria-pressed={selected === index}
        onClick={() => setSelected(index)}>Panel {index + 1} · {sourceOptions.find((option) => option.value === item.source)?.label}</button>)}
      <button type="button" aria-pressed={selected === 'captions'} onClick={() => setSelected('captions')}>Captions</button>
      {spec.band && <button type="button" aria-pressed={selected === 'band'} onClick={() => setSelected('band')}>Title band</button>}
    </div>
    {compact && layerActions}
  </section>

  return (
    <section className="grid gap-5">
      <Link className="text-sm text-muted-foreground hover:text-ink" to="/layouts">← Layouts</Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid min-w-0 flex-1 gap-1">
          <label className="text-sm text-muted-foreground" htmlFor="layout-name">Layout name</label>
          <Input id="layout-name" className="max-w-md text-lg" value={name} maxLength={maximumNameLength}
            placeholder="Camera top, minimap corner" onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {layoutId && <Button variant="outline" type="button" onClick={() => setConfirmDelete(true)}>Delete</Button>}
          <Button type="button" disabled={save.isPending || problems.length > 0} title={problems.join(' ')} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save layout'}
          </Button>
        </div>
      </header>
      <CommandError error={save.error} />
      {problems.length > 0 && name.trim() && <p className="text-sm text-muted-foreground">{problems.join(' ')}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
        {compact && <div className="grid min-w-0 gap-3">{presets}{layers}</div>}
        <div className="grid justify-items-center gap-3">
          <LayoutCanvas spec={spec} frameUrl={frameUrl} webcam={webcam} selected={selected} onSelect={setSelected}
            onChange={setSpec} height={compact ? compactCanvasHeight : canvasDisplayHeight} />
          <p className="max-w-[360px] text-center text-xs text-muted-foreground">Drag panels and the captions anywhere, and a panel's corner to resize. Drag the title band up or down. Arrow keys nudge whatever is selected.</p>
        </div>

        <div className="grid min-w-0 gap-4">
          {!compact && presets}

          <section className="panel grid gap-3" aria-labelledby="layout-preview-source">
            <h2 id="layout-preview-source" className="font-medium">Preview on</h2>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-56 flex-1">
                <Select aria-label="Preview recording" className="mt-0" value={scanId ?? ''} options={recordingOptions}
                  onChange={(value) => { setScanId(value || undefined); setFrameMs(defaultFrameMs) }} />
              </div>
              <Button variant="outline" type="button" disabled={!scanId} onClick={() => setFrameMs(frameMs + frameStepMs)}>Later frame</Button>
              <Button variant="outline" type="button" disabled={exact.isPending} onClick={() => exact.mutate()}>
                {exact.isPending ? 'Rendering…' : 'Render exact preview'}
              </Button>
            </div>
            {scanId && recording.isSuccess && !recording.data.webcam_preview_artifact_id &&
              <p className="text-sm text-muted-foreground">This recording has no clips yet, so the test card is shown. Create a clip from it to preview on its footage.</p>}
            {scanId && recording.isSuccess && !webcam &&
              <p className="text-sm text-muted-foreground">No webcam box for this recording yet; webcam panels show a placeholder.</p>}
            <CommandError error={exact.error} />
            <ReadNotice query={recordings} what="preview recordings" />
            <ReadNotice query={recording} what="the selected recording's preview settings" />
          </section>

          {!compact && layers}

          {panel && panelIndex !== undefined && <section className="panel grid gap-3" aria-labelledby="layout-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="layout-panel" className="font-medium">Panel {panelIndex + 1} of {spec.panels.length}</h2>
              {!compact && layerActions}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Shows</span>
                <Select aria-label="Panel source" className="mt-0" value={panel.source} options={sourceOptions}
                  onChange={(value) => {
                    const source = value as LayoutPanel['source']
                    changePanel(panelIndex, { source, region: source === 'region' ? panel.region : null })
                    if (source === 'region' && !panel.region) setPickingRegion(true)
                  }} />
              </label>
              <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Fit</span>
                <Select aria-label="Panel fit" className="mt-0" value={panel.fit} options={fitOptions}
                  onChange={(value) => changePanel(panelIndex, { fit: value as LayoutPanel['fit'] })} />
              </label>
            </div>
            {panel.source === 'region' && <Button className="justify-self-start" variant="outline" size="sm" type="button"
              onClick={() => setPickingRegion(true)}>{panel.region ? 'Redraw region' : 'Draw region'}</Button>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(['x', 'y', 'width', 'height'] as const).map((key) => <NumberField key={key} label={key === 'x' ? 'Left' : key === 'y' ? 'Top' : key === 'width' ? 'Width' : 'Height'}
                value={panel.frame[key]} min={key === 'width' || key === 'height' ? minimumPanelSide : 0}
                max={key === 'x' || key === 'width' ? canvasWidth : canvasHeight}
                onChange={(value) => changePanel(panelIndex, { frame: clampFrame({ ...panel.frame, [key]: value }) })} />)}
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <NumberField label="Border" value={panel.border?.width ?? 0} min={0} max={maximumBorder}
                onChange={(value) => changePanel(panelIndex, { border: { width: Math.min(maximumBorder, Math.max(0, even(value))), color: panel.border?.color ?? '#ffffff' } })} />
              {(panel.border?.width ?? 0) > 0 && <ColourField label="Border colour" value={panel.border?.color ?? '#ffffff'}
                onChange={(color) => changePanel(panelIndex, { border: { width: panel.border?.width ?? 0, color } })} />}
            </div>
          </section>}

          {selected === 'captions' && <section className="panel grid gap-3" aria-labelledby="layout-captions">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="layout-captions" className="font-medium">Captions</h2>
              <Button size="sm" variant="ghost" type="button" disabled={caption.x === canvasWidth / 2}
                onClick={() => setSpec(placeCaptions(spec, canvasWidth / 2, caption.y))}>Centre across</Button>
            </div>
            <p className="text-sm text-muted-foreground">Spoken captions are centred on this point. Drag them on the frame or set it here.</p>
            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <NumberField label="Caption across" value={caption.x} min={minimumCaptionX} max={maximumCaptionX}
                onChange={(value) => setSpec(placeCaptions(spec, value, caption.y))} />
              <NumberField label="Caption down" value={caption.y} min={minimumCaptionY} max={maximumCaptionY}
                onChange={(value) => setSpec(placeCaptions(spec, caption.x, value))} />
            </div>
          </section>}

          {selected === 'band' && spec.band && <section className="panel grid gap-3" aria-labelledby="layout-band">
            <h2 id="layout-band" className="font-medium">Title band</h2>
            <p className="text-sm text-muted-foreground">The clip's title is set in this band, in white on a dark band and black on a light one.</p>
            <div className="flex flex-wrap items-end gap-4">
              <NumberField label="Band top" value={spec.band.y} min={0} max={canvasHeight - spec.band.height}
                onChange={(value) => spec.band && setSpec({ ...spec, band: { ...spec.band, y: Math.min(canvasHeight - spec.band.height, Math.max(0, even(value))) } })} />
              <NumberField label="Band height" value={spec.band.height} min={minimumBandHeight} max={maximumBandHeight}
                onChange={(value) => spec.band && setSpec({ ...spec, band: { ...spec.band,
                  height: Math.min(maximumBandHeight, Math.max(minimumBandHeight, even(value))) } })} />
              <ColourField label="Band colour" value={spec.band.color}
                onChange={(color) => spec.band && setSpec({ ...spec, band: { ...spec.band, color } })} />
            </div>
          </section>}

          <section className="panel grid gap-3" aria-labelledby="layout-frame">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="layout-frame" className="font-medium">Whole frame</h2>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <label className="grid min-w-48 gap-1 text-sm"><span className="text-muted-foreground">Background</span>
                <Select aria-label="Background" className="mt-0" value={spec.background.kind} options={backgroundOptions}
                  onChange={(value) => {
                    const kind = value as LayoutSpec['background']['kind']
                    setSpec({ ...spec, background: kind === 'color' ? { kind, color: spec.background.color ?? '#101014' } : { kind } })
                  }} />
              </label>
              {spec.background.kind === 'color' && <ColourField label="Background colour" value={spec.background.color ?? '#101014'}
                onChange={(color) => setSpec({ ...spec, background: { kind: 'color', color } })} />}
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={Boolean(spec.band)} onChange={(event) => {
                  setSpec({ ...spec, band: event.target.checked ? { y: 700, height: 180, color: '#ffffff' } : null })
                  setSelected(event.target.checked ? 'band' : undefined)
                }} />
                Title band
              </label>
            </div>
          </section>

          <TextSection spec={spec} onChange={setSpec} />
        </div>
      </div>

      <Dialog open={pickingRegion} onOpenChange={setPickingRegion}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-medium">Choose the part of the stream</DialogTitle>
            <DialogDescription>Drag over the minimap, the chat or anything else this panel should show.</DialogDescription>
          </DialogHeader>
          {panel && panelIndex !== undefined && <RegionPicker frameUrl={frameUrl} initial={panel.region}
            onCancel={() => setPickingRegion(false)}
            onSave={(region) => { changePanel(panelIndex, { source: 'region', region }); setPickingRegion(false) }} />}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => { if (!open) setPreview(undefined) }}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medium">Exact preview</DialogTitle>
            <DialogDescription>Rendered by ClipFarm the way clips will be, with a sample title and caption.</DialogDescription>
          </DialogHeader>
          {preview && (failedPreview === preview ? <p role="alert">Couldn't display the rendered preview. Close this window and render it again.</p>
            : <img className="mx-auto max-h-[72dvh] rounded-md border border-line" src={preview} alt="Rendered layout preview" onError={() => setFailedPreview(preview)} />)}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="border-line-hover bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medium">Delete {initialName || 'this layout'}?</DialogTitle>
            <DialogDescription>Recordings using it go back to the workspace default. Clips already made keep their layout.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="destructive" type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? 'Deleting…' : 'Delete layout'}
            </Button>
          </div>
          <CommandError error={remove.error} />
        </DialogContent>
      </Dialog>
    </section>
  )
}

