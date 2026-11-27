import { useRef, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Trash2, Upload } from 'lucide-react'
import { CommandError, FieldError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { LayoutSpec } from './api'
import {
  defaultFont, deleteFont, fontFileTypes, fontsQuery, maximumCaptionSize, maximumFontBytes, maximumTitleSize,
  minimumCaptionSize, minimumTitleSize, uploadFont, useClipFonts,
} from './fonts'
import { ColourField, Group, NumberField } from './layout-properties'
import {
  resolvedTypography, textCss, textLimits, type CaptionStyle, type TextAlign, type TextCase, type TitleStyle, type Typography,
} from './text-style'

const percent = 100
const caseOptions: { value: TextCase; label: string; name: string }[] = [
  { value: 'as_written', label: 'Aa', name: 'As written' },
  { value: 'upper', label: 'AA', name: 'Uppercase' },
  { value: 'lower', label: 'aa', name: 'Lowercase' },
]
const alignOptions: { value: TextAlign; icon: typeof AlignLeft; name: string }[] = [
  { value: 'left', icon: AlignLeft, name: 'Align left' },
  { value: 'center', icon: AlignCenter, name: 'Align centre' },
  { value: 'right', icon: AlignRight, name: 'Align right' },
]
const textRows = {
  title: { label: 'Title', min: minimumTitleSize, max: maximumTitleSize, sample: 'Your clip title' },
  captions: { label: 'Captions', min: minimumCaptionSize, max: maximumCaptionSize, sample: 'WHAT A LANDING' },
} as const
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)))

// A labelled row of controls inside a text group, like a Figma section.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <div className="layout-text-section">
    <h3>{title}</h3>
    {children}
  </div>
}

// A number with its label beside it, for the compact rows under Fill, Stroke and Shadow.
function InlineNumber({ label, value, min, max, step = 1, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void
}) {
  return <label className="layout-inline-number">
    <span>{label}</span>
    <input type="number" inputMode="numeric" min={min} max={max} step={step} value={value}
      onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(clamp(next, min, max)) }} />
  </label>
}

function Toggle({ pressed, label, onClick, children }: { pressed: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="layout-toggle" aria-pressed={pressed} aria-label={label} title={label} onClick={onClick}>{children}</button>
}

// Font, size, colour, weight, spacing, case, stroke and shadow of the clip title or spoken captions.
export function TextProperties({ spec, onChange, only }: { spec: LayoutSpec; onChange: (spec: LayoutSpec) => void; only: keyof Typography }) {
  const { fonts } = useClipFonts()
  const resolved = resolvedTypography(spec)
  const style = resolved[only]
  const row = textRows[only]
  const isTitle = only === 'title'
  function change(changes: Partial<Record<keyof TitleStyle | keyof CaptionStyle, unknown>>) {
    const next = { ...resolved, [only]: { ...style, ...changes } }
    onChange({ ...spec, typography: next as Typography })
  }
  const bundled = fonts.filter((font) => !font.custom).map((font) => ({ value: font.id, label: font.name }))
  const custom = fonts.filter((font) => font.custom).map((font) => ({ value: font.id, label: font.name, hint: 'Your font' }))
  const options = [...bundled, ...custom]
  const selectedCustom = fonts.find((font) => font.id === style.font)?.custom

  return <Group id={`layout-text-${only}`} title={row.label}>
    <p className="layout-font-sample" style={{ ...textCss(style, 0.4), fontSize: undefined, opacity: undefined }}>{row.sample}</p>

    <Section title="Typeface">
      <Select aria-label={`${row.label} font`} className="mt-0" value={style.font}
        options={options.length ? options : [{ value: style.font, label: 'Loading fonts…' }]}
        onChange={(font) => change({ font })} />
      <FontActions selected={selectedCustom ? style.font : undefined} onUploaded={(font) => change({ font })}
        onDeleted={() => change({ font: defaultFont })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Size" value={style.size} min={row.min} max={row.max} step={1}
          onChange={(size) => change({ size: clamp(size, row.min, row.max) })} />
        <NumberField label="Letter spacing" value={style.letter_spacing} min={textLimits.minimumSpacing} max={textLimits.maximumSpacing} step={1}
          onChange={(spacing) => change({ letter_spacing: clamp(spacing, textLimits.minimumSpacing, textLimits.maximumSpacing) })} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="layout-segmented" role="group" aria-label="Weight and style">
          <Toggle pressed={style.bold} label="Bold" onClick={() => change({ bold: !style.bold })}><Bold aria-hidden="true" /></Toggle>
          <Toggle pressed={style.italic} label="Italic" onClick={() => change({ italic: !style.italic })}><Italic aria-hidden="true" /></Toggle>
        </div>
        <div className="layout-segmented" role="group" aria-label="Letter case">
          {caseOptions.map((option) => <Toggle key={option.value} pressed={style.case === option.value} label={option.name}
            onClick={() => change({ case: option.value })}>{option.label}</Toggle>)}
        </div>
        {isTitle && <div className="layout-segmented" role="group" aria-label="Alignment">
          {alignOptions.map(({ value, icon: Icon, name }) => <Toggle key={value} pressed={(style as Required<TitleStyle>).align === value} label={name}
            onClick={() => change({ align: value })}><Icon aria-hidden="true" /></Toggle>)}
        </div>}
      </div>
    </Section>

    <Section title="Fill">
      {isTitle && <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={style.color === null} onCheckedChange={(checked) => change({ color: checked === true ? null : '#ffffff' })} />
        <span className="text-muted-foreground">Automatic: white, or black on a light band</span>
      </label>}
      <div className="layout-text-row">
        {style.color !== null ? <ColourField label="Text colour" value={style.color} onChange={(color) => change({ color })} /> : <span />}
        <InlineNumber label="Opacity %" value={style.opacity} min={0} max={percent} step={5} onChange={(opacity) => change({ opacity })} />
      </div>
      {!isTitle && <ColourField label="Word being said" value={(style as Required<CaptionStyle>).highlight}
        onChange={(highlight) => change({ highlight })} />}
    </Section>

    <Section title="Stroke">
      {isTitle && <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={style.stroke_width === null} onCheckedChange={(checked) => change({ stroke_width: checked === true ? null : 4 })} />
        <span className="text-muted-foreground">Automatic: outlined above the picture, none in a band</span>
      </label>}
      <div className="layout-text-row">
        <ColourField label="Stroke colour" value={style.stroke_color} onChange={(stroke_color) => change({ stroke_color })} />
        {style.stroke_width !== null && <InlineNumber label="Width" value={style.stroke_width} min={0} max={textLimits.stroke}
          onChange={(width) => change({ stroke_width: width })} />}
      </div>
    </Section>

    <Section title="Shadow">
      {isTitle && <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={style.shadow_offset === null} onCheckedChange={(checked) => change({ shadow_offset: checked === true ? null : 2 })} />
        <span className="text-muted-foreground">Automatic: a small shadow above the picture, none in a band</span>
      </label>}
      <div className="layout-text-row">
        <ColourField label="Shadow colour" value={style.shadow_color} onChange={(shadow_color) => change({ shadow_color })} />
        <InlineNumber label="Opacity %" value={style.shadow_opacity} min={0} max={percent} step={5}
          onChange={(opacity) => change({ shadow_opacity: opacity })} />
      </div>
      {style.shadow_offset !== null && <div className="layout-text-row">
        <span />
        <InlineNumber label="Distance" value={style.shadow_offset} min={0} max={textLimits.shadow}
          onChange={(offset) => change({ shadow_offset: offset })} />
      </div>}
    </Section>
  </Group>
}

// Upload a font file to this computer, or delete the uploaded font that is selected.
function FontActions({ selected, onUploaded, onDeleted }: { selected?: string; onUploaded: (font: string) => void; onDeleted: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [tooLarge, setTooLarge] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const upload = useMutation({
    mutationFn: uploadFont,
    onSuccess: (font) => { notify({ text: `Added ${font.name}` }); onUploaded(font.id) },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: fontsQuery.queryKey }),
  })
  const removal = useMutation({
    mutationFn: deleteFont,
    // The layer falls back to the default font rather than pointing at a file that is gone.
    onSuccess: () => { notify({ text: 'Font deleted' }); onDeleted() },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: fontsQuery.queryKey }),
  })
  return <div className="grid gap-2">
    <div className="flex flex-wrap gap-2">
      <input ref={input} type="file" accept={fontFileTypes} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setTooLarge(file.size > maximumFontBytes)
          if (file.size <= maximumFontBytes) upload.mutate(file)
        }} />
      <Button type="button" variant="outline" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
        <Upload aria-hidden="true" />{upload.isPending ? 'Adding font…' : 'Upload font'}
      </Button>
      {selected && <Button type="button" variant="ghost" size="sm" disabled={removal.isPending} className="text-muted-foreground"
        onClick={() => removal.mutate(selected)}><Trash2 aria-hidden="true" />Delete this font</Button>}
    </div>
    <p className="text-xs text-muted-foreground">A .ttf or .otf file up to 8 MB, kept on this computer.</p>
    <FieldError message={tooLarge ? 'That file is over 8 MB. Choose a smaller font file.' : ''} />
    <CommandError error={upload.error ?? removal.error} />
  </div>
}
