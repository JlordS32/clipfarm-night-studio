import { useEffect, useState, useSyncExternalStore } from 'react'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Captions, ChevronDown, ChevronUp, Crop, Gamepad2, GripVertical, Lock, Trash2, Type, Video } from 'lucide-react'
import { CommandError, QueryError, ReadNotice } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { busyRetryDelay, retryWhenBusy } from '../../shared/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  createLayout, deleteLayout, layoutQuery, maximumNameLength, maximumPanels, previewRecordingsQuery, previewWebcamQuery,
  renderPreview, sampleFrameWebcam, sourceFrameUrl, updateLayout, type LayoutPanel, type LayoutSpec,
} from './api'
import { layoutProblems } from './geometry'
import { LayoutCanvas, type Selection } from './layout-canvas'
import { BandProperties, CaptionProperties, FrameProperties, PanelProperties } from './layout-properties'
import { TextProperties } from './text-properties'
import { sourceOptions } from './sources'
import { layoutPresets } from './presets'
import { RegionPicker } from './region-picker'

const canvasDisplayHeight = 640
const compactCanvasHeight = 420
const compactEditor = '(width < 64rem)'

function subscribeToCompactEditor(onChange: () => void) {
  const query = window.matchMedia(compactEditor)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const isCompactEditor = () => window.matchMedia(compactEditor).matches
const defaultFrameMs = 1000
const frameStepMs = 5000
const newPanelFrame = { x: 340, y: 760, width: 400, height: 400 }
const newBand = { y: 700, height: 180, color: '#ffffff' }
const sourceIcons = { gameplay: Gamepad2, webcam: Video, region: Crop } as const

// The inspector groups settings by what they change; new settings join a tab instead of lengthening the page.
type InspectorTab = 'layer' | 'frame' | 'text'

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
  const [tab, setTab] = useState<InspectorTab>('layer')
  const [scanId, setScanId] = useState<string>()
  const [frameMs, setFrameMs] = useState(defaultFrameMs)
  const [pickingRegion, setPickingRegion] = useState(false)
  const [preview, setPreview] = useState<string>()
  const [failedPreview, setFailedPreview] = useState<string>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dragIndex, setDragIndex] = useState<number>()
  const [dropIndex, setDropIndex] = useState<number>()
  const cache = useQueryClient()
  const notify = useToast()
  const navigate = useNavigate()
  const recordings = useQuery(previewRecordingsQuery)
  const recording = useQuery({ ...previewWebcamQuery(scanId ?? ''), enabled: Boolean(scanId) })
  // Without footage the backend serves its sample frame, whose camera box is known.
  const hasFootage = Boolean(scanId && recording.data?.webcam_preview_artifact_id)
  const webcam = hasFootage ? recording.data?.webcam_box ?? undefined : sampleFrameWebcam
  const frameUrl = sourceFrameUrl(scanId, frameMs)
  const panelIndex = typeof selected === 'number' ? selected : undefined
  const panel = panelIndex === undefined ? undefined : spec.panels[panelIndex]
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

  // Choosing a layer, on the frame or in the list, opens its settings.
  function select(next: Selection) {
    setSelected(next)
    if (next !== undefined) setTab('layer')
  }

  function changePanel(index: number, changes: Partial<LayoutPanel>) {
    setSpec({ ...spec, panels: spec.panels.map((item, at) => at === index ? { ...item, ...changes } : item) })
  }

  // Moves a panel to another drawing position; the selection follows the panel it was on.
  function movePanelTo(from: number, to: number) {
    if (from === to || to < 0 || to >= spec.panels.length) return
    const panels = [...spec.panels]
    const [moved] = panels.splice(from, 1)
    panels.splice(to, 0, moved)
    setSpec({ ...spec, panels })
    if (typeof selected === 'number') setSelected(panels.indexOf(spec.panels[selected]))
  }

  function removePanel(index: number) {
    if (spec.panels.length === 1) return
    setSpec({ ...spec, panels: spec.panels.filter((_, at) => at !== index) })
    if (selected === index) setSelected(undefined)
    else if (typeof selected === 'number' && selected > index) setSelected(selected - 1)
  }

  // A new layer is added on top and selected; a part of the stream opens the region picker straight away.
  function addLayer(kind: string) {
    if (kind === 'band') {
      setSpec({ ...spec, band: newBand })
      select('band')
      return
    }
    const source = kind as LayoutPanel['source']
    setSpec({ ...spec, panels: [...spec.panels, { source, frame: newPanelFrame, fit: 'cover' }] })
    select(spec.panels.length)
    if (source === 'region') setPickingRegion(true)
  }

  function removeBand() {
    setSpec({ ...spec, band: null })
    if (selected === 'band') setSelected(undefined)
  }

  const recordingOptions = [
    { value: '', label: 'Sample stream' },
    ...(recordings.data ?? []).map((item) => ({ value: item.id, label: item.name || item.creator || item.url })),
  ]
  const addOptions = [
    ...(spec.panels.length < maximumPanels ? sourceOptions : []),
    ...(spec.band ? [] : [{ value: 'band', label: 'Title band' }]),
  ]
  // Fonts belong to the captions and the title band, so the Text tab opens only for those layers.
  const textTarget = selected === 'captions' ? 'captions' : selected === 'band' ? 'title' : undefined
  const shownTab = tab === 'text' && !textTarget ? 'layer' : tab
  // Listed top to bottom in the order they are drawn over each other: captions and the band always on top.
  const panelLayers = spec.panels.map((item, index) => ({ item, index })).reverse()

  return (
    <section className="layout-editor">
      <header className="layout-toolbar">
        <Button asChild variant="ghost" size="sm"><Link to="/layouts"><ArrowLeft aria-hidden="true" />Layouts</Link></Button>
        <label className="sr-only" htmlFor="layout-name">Layout name</label>
        <Input id="layout-name" className="layout-name" value={name} maxLength={maximumNameLength}
          placeholder="Name this layout" onChange={(event) => setName(event.target.value)} />
        <div className="ml-auto flex flex-wrap gap-2">
          {layoutId && <Button variant="ghost" type="button" onClick={() => setConfirmDelete(true)}>Delete</Button>}
          <Button type="button" disabled={save.isPending || problems.length > 0} title={problems.join(' ')} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save layout'}
          </Button>
        </div>
      </header>
      <CommandError error={save.error} />
      {problems.length > 0 && name.trim() && <p className="text-sm text-muted-foreground">{problems.join(' ')}</p>}

      <div className="layout-workspace">
        <aside className="layout-rail" aria-labelledby="layout-layers">
          <header>
            <h2 id="layout-layers">Layers</h2>
            <Select aria-label="Add layer" compact className="layout-add-layer" value="" placeholder="Add layer"
              disabled={addOptions.length === 0} options={addOptions} onChange={addLayer} />
          </header>
          {/* The renderer draws the title band and the text over every panel, so these two never move in the stack. */}
          <h3 className="layout-layer-heading" id="layout-pinned"><Lock aria-hidden="true" />Always on top</h3>
          <ul className="layout-layer-list" aria-labelledby="layout-pinned">
            <li data-selected={selected === 'captions'}><button type="button" aria-pressed={selected === 'captions'} onClick={() => select('captions')}>
              <Captions aria-hidden="true" /><span>Captions</span>
            </button></li>
            {spec.band && <li data-selected={selected === 'band'}>
              <button type="button" aria-pressed={selected === 'band'} onClick={() => select('band')}>
                <Type aria-hidden="true" /><span>Title band</span>
              </button>
              <div className="layout-layer-actions">
                <button type="button" data-remove aria-label="Remove title band" title="Remove" onClick={removeBand}><Trash2 aria-hidden="true" /></button>
              </div>
            </li>}
          </ul>
          <h3 className="layout-layer-heading" id="layout-panels">Panels</h3>
          <ul className="layout-layer-list" aria-labelledby="layout-panels">
            {panelLayers.map(({ item, index }) => {
              const Icon = sourceIcons[item.source]
              const label = `${sourceOptions.find((option) => option.value === item.source)?.label} (panel ${index + 1})`
              // The list runs top layer first, so "up" brings a panel forward.
              return <li key={index} data-selected={selected === index} data-drop={dropIndex === index && dragIndex !== index}
                draggable onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; setDragIndex(index) }}
                onDragOver={(event) => { if (dragIndex === undefined) return; event.preventDefault(); setDropIndex(index) }}
                onDragLeave={() => setDropIndex((current) => current === index ? undefined : current)}
                onDrop={(event) => { event.preventDefault(); if (dragIndex !== undefined) movePanelTo(dragIndex, index) }}
                onDragEnd={() => { setDragIndex(undefined); setDropIndex(undefined) }}>
                <GripVertical className="layout-layer-grip" aria-hidden="true" />
                <button type="button" aria-pressed={selected === index} onClick={() => select(index)}>
                  <Icon aria-hidden="true" /><span>{sourceOptions.find((option) => option.value === item.source)?.label}</span>
                  <span className="layout-layer-note">Panel {index + 1}</span>
                </button>
                <div className="layout-layer-actions">
                  <button type="button" aria-label={`Move ${label} up`} title="Bring forward" disabled={index === spec.panels.length - 1}
                    onClick={() => movePanelTo(index, index + 1)}><ChevronUp aria-hidden="true" /></button>
                  <button type="button" aria-label={`Move ${label} down`} title="Send back" disabled={index === 0}
                    onClick={() => movePanelTo(index, index - 1)}><ChevronDown aria-hidden="true" /></button>
                  <button type="button" data-remove aria-label={`Remove ${label}`} title={spec.panels.length === 1 ? 'A layout needs one panel' : 'Remove'}
                    disabled={spec.panels.length === 1} onClick={() => removePanel(index)}><Trash2 aria-hidden="true" /></button>
                </div>
              </li>
            })}
          </ul>
          {!layoutId && <section className="layout-presets" aria-labelledby="layout-start">
            <h2 id="layout-start">Start from</h2>
            <Select aria-label="Start from" className="mt-0" value="" placeholder="Choose a starting layout"
              options={layoutPresets.map((preset) => ({ value: preset.id, label: preset.name }))}
              onChange={(id) => {
                const preset = layoutPresets.find((item) => item.id === id)
                if (preset) { setSpec(preset.spec); select(0) }
              }} />
          </section>}
        </aside>

        <div className="layout-stage" role="group" aria-label="Clip frame">
          <LayoutCanvas spec={spec} frameUrl={frameUrl} webcam={webcam} selected={selected} onSelect={(next) => select(next)}
            onChange={setSpec} height={compact ? compactCanvasHeight : canvasDisplayHeight} />
          <section className="layout-preview-bar" aria-labelledby="layout-preview-source">
            <h2 id="layout-preview-source" className="sr-only">Preview on</h2>
            <Select aria-label="Preview recording" className="mt-0" value={scanId ?? ''} options={recordingOptions}
              onChange={(value) => { setScanId(value || undefined); setFrameMs(defaultFrameMs) }} />
            <div className="flex gap-2">
              <Button variant="outline" size="sm" type="button" disabled={!hasFootage} onClick={() => setFrameMs(frameMs + frameStepMs)}>Later frame</Button>
              <Button variant="outline" size="sm" type="button" className="flex-1" disabled={exact.isPending} onClick={() => exact.mutate()}>
                {exact.isPending ? 'Rendering…' : 'Render exact preview'}
              </Button>
            </div>
            {scanId && recording.isSuccess && !hasFootage &&
              <p className="text-xs text-muted-foreground">No clips from this recording yet, so the sample stream is shown.</p>}
            {hasFootage && !webcam &&
              <p className="text-xs text-muted-foreground">No webcam box for this recording yet; webcam panels show a placeholder.</p>}
            <CommandError error={exact.error} />
            <ReadNotice query={recordings} what="recordings" />
            <ReadNotice query={recording} what="this recording's preview" />
          </section>
        </div>

        <Tabs className="layout-inspector" value={shownTab} onValueChange={(value) => setTab(value as InspectorTab)}>
          <TabsList variant="line" aria-label="Layout settings">
            <TabsTrigger value="layer">Layer</TabsTrigger>
            <TabsTrigger value="frame">Frame</TabsTrigger>
            <TabsTrigger value="text" disabled={!textTarget} title={textTarget ? undefined : 'Select the captions or the title band'}>Text</TabsTrigger>
          </TabsList>
          <TabsContent value="layer" className="layout-inspector-body">
            {panel && panelIndex !== undefined && <PanelProperties panel={panel} index={panelIndex} count={spec.panels.length}
              onChange={(changes) => changePanel(panelIndex, changes)} onPickRegion={() => setPickingRegion(true)}
              onMove={(offset) => movePanelTo(panelIndex, panelIndex + offset)} onRemove={() => removePanel(panelIndex)} />}
            {selected === 'captions' && <CaptionProperties spec={spec} onChange={setSpec} />}
            {selected === 'band' && spec.band && <BandProperties band={spec.band} spec={spec} onChange={setSpec} />}
            {selected === undefined && <p className="text-sm text-muted-foreground">
              Choose a layer on the frame or in the list. Drag panels and the captions anywhere, and a panel's corner to resize. Arrow keys nudge whatever is selected.
            </p>}
          </TabsContent>
          <TabsContent value="frame" className="layout-inspector-body">
            <FrameProperties spec={spec} onChange={setSpec} />
          </TabsContent>
          <TabsContent value="text" className="layout-inspector-body">
            {textTarget && <TextProperties spec={spec} onChange={setSpec} only={textTarget} />}
          </TabsContent>
        </Tabs>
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
