import { useEffect, useState, useSyncExternalStore } from 'react'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Captions, Crop, Gamepad2, Plus, Type, Video } from 'lucide-react'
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
import { BandProperties, CaptionProperties, FrameProperties, PanelProperties, TextProperties } from './layout-properties'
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

  function movePanel(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= spec.panels.length) return
    const panels = [...spec.panels]
    ;[panels[index], panels[target]] = [panels[target], panels[index]]
    setSpec({ ...spec, panels })
    setSelected(target)
  }

  const recordingOptions = [
    { value: '', label: 'Sample stream' },
    ...(recordings.data ?? []).map((item) => ({ value: item.id, label: item.name || item.creator || item.url })),
  ]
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
            <Button size="sm" variant="ghost" type="button" disabled={spec.panels.length >= maximumPanels} onClick={() => {
              setSpec({ ...spec, panels: [...spec.panels, { source: 'gameplay', frame: newPanelFrame, fit: 'cover' }] })
              select(spec.panels.length)
            }}><Plus aria-hidden="true" />Add panel</Button>
          </header>
          <ul className="layout-layer-list">
            <li><button type="button" aria-pressed={selected === 'captions'} onClick={() => select('captions')}>
              <Captions aria-hidden="true" /><span>Captions</span>
            </button></li>
            {spec.band && <li><button type="button" aria-pressed={selected === 'band'} onClick={() => select('band')}>
              <Type aria-hidden="true" /><span>Title band</span>
            </button></li>}
            {panelLayers.map(({ item, index }) => {
              const Icon = sourceIcons[item.source]
              return <li key={index}><button type="button" aria-pressed={selected === index} onClick={() => select(index)}>
                <Icon aria-hidden="true" /><span>{sourceOptions.find((option) => option.value === item.source)?.label}</span>
                <span className="layout-layer-note">Panel {index + 1}</span>
              </button></li>
            })}
          </ul>
          {!layoutId && <section className="layout-presets" aria-labelledby="layout-start">
            <h2 id="layout-start">Start from</h2>
            <div>
              {layoutPresets.map((preset) => <Button key={preset.id} variant="ghost" size="sm" type="button"
                onClick={() => { setSpec(preset.spec); select(0) }}>{preset.name}</Button>)}
            </div>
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
            <ReadNotice query={recordings} what="preview recordings" />
            <ReadNotice query={recording} what="the selected recording's preview settings" />
          </section>
        </div>

        <Tabs className="layout-inspector" value={tab} onValueChange={(value) => setTab(value as InspectorTab)}>
          <TabsList variant="line" aria-label="Layout settings">
            <TabsTrigger value="layer">Layer</TabsTrigger>
            <TabsTrigger value="frame">Frame</TabsTrigger>
            <TabsTrigger value="text">Text</TabsTrigger>
          </TabsList>
          <TabsContent value="layer" className="layout-inspector-body">
            {panel && panelIndex !== undefined && <PanelProperties panel={panel} index={panelIndex} count={spec.panels.length}
              onChange={(changes) => changePanel(panelIndex, changes)} onPickRegion={() => setPickingRegion(true)}
              onMove={(offset) => movePanel(panelIndex, offset)}
              onRemove={() => { setSpec({ ...spec, panels: spec.panels.filter((_, at) => at !== panelIndex) }); setSelected(undefined) }} />}
            {selected === 'captions' && <CaptionProperties spec={spec} onChange={setSpec} />}
            {selected === 'band' && spec.band && <BandProperties band={spec.band} spec={spec} onChange={setSpec} />}
            {selected === undefined && <p className="text-sm text-muted-foreground">
              Choose a layer on the frame or in the list. Drag panels and the captions anywhere, and a panel's corner to resize. Arrow keys nudge whatever is selected.
            </p>}
          </TabsContent>
          <TabsContent value="frame" className="layout-inspector-body">
            <FrameProperties spec={spec} onChange={setSpec} onBandToggled={(on) => select(on ? 'band' : undefined)} />
          </TabsContent>
          <TabsContent value="text" className="layout-inspector-body">
            <TextProperties spec={spec} onChange={setSpec} />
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
