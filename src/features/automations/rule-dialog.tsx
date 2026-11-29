import { cloneElement, useId, useState, type FormEvent, type ReactElement } from 'react'
import { CommandError, FieldError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { blankActions, blankConditions, clipModes, reviewModes, ruleLimits, type Rule, type RuleInput } from './api'
import { clipModeLabels, dayNames, hourLabel, platformNames, reviewLabels } from './presentation'
import { useAutomationCommands } from './use-automation-commands'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

type Streamer = { id: string; name: string }
type ControlProps = { id?: string; 'aria-describedby'?: string }
// Word lists are typed as one comma-separated line.
type Draft = Omit<RuleInput, 'conditions'> & {
  conditions: Omit<RuleInput['conditions'], 'categories_include' | 'categories_exclude' | 'title_includes' | 'title_excludes' | 'min_viewers' | 'min_minutes_live'> & {
    categories_include: string; categories_exclude: string; title_includes: string; title_excludes: string
    min_viewers: string; min_minutes_live: string
  }
}
const ownTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const anyHour = ''
const startHours = [{ value: anyHour, label: 'Any time' }, ...Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: hourLabel(hour) }))]
const endHours = Array.from({ length: 24 }, (_, index) => ({ value: String(index + 1), label: hourLabel(index + 1) }))

function toDraft(rule?: Rule, profileId?: string): Draft {
  const conditions = rule?.conditions ?? { ...blankConditions, timezone: ownTimeZone }
  const words = (list: string[]) => list.join(', ')
  const count = (value: number | null) => value === null ? '' : String(value)
  return {
    name: rule?.name ?? '',
    profile_id: rule ? rule.profile_id : profileId ?? null,
    enabled: rule?.enabled ?? true,
    actions: rule?.actions ?? blankActions,
    conditions: {
      ...conditions,
      categories_include: words(conditions.categories_include), categories_exclude: words(conditions.categories_exclude),
      title_includes: words(conditions.title_includes), title_excludes: words(conditions.title_excludes),
      min_viewers: count(conditions.min_viewers), min_minutes_live: count(conditions.min_minutes_live),
    },
  }
}

function wordList(text: string) {
  return [...new Set(text.split(',').map((word) => word.trim()).filter(Boolean))]
}

// The checks the backend makes too, so the owner sees the problem beside its field rather than after saving.
function validate(draft: Draft): { input?: RuleInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  const name = draft.name.trim().replace(/\s+/g, ' ')
  if (!name) errors.name = 'Name the rule.'
  const lists = {
    categories_include: wordList(draft.conditions.categories_include), categories_exclude: wordList(draft.conditions.categories_exclude),
    title_includes: wordList(draft.conditions.title_includes), title_excludes: wordList(draft.conditions.title_excludes),
  }
  for (const [field, words] of Object.entries(lists)) {
    if (words.length > ruleLimits.words) errors[field] = `Use at most ${ruleLimits.words}.`
    else if (words.some((word) => word.length > ruleLimits.wordLength)) errors[field] = `Keep each to ${ruleLimits.wordLength} characters.`
  }
  const number = (field: 'min_viewers' | 'min_minutes_live', maximum: number) => {
    const text = draft.conditions[field].trim()
    if (!text) return null
    const value = Number(text)
    if (!Number.isInteger(value) || value < 0 || value > maximum) errors[field] = `Enter a whole number up to ${maximum.toLocaleString()}.`
    return value
  }
  const min_viewers = number('min_viewers', 100_000_000)
  const min_minutes_live = number('min_minutes_live', ruleLimits.minutesLive)
  const { start_hour, end_hour } = draft.conditions
  if (start_hour !== null && start_hour === end_hour) errors.hours = 'The start and end hour must differ.'
  const perHour = draft.actions.clips_per_hour
  if (!Number.isInteger(perHour) || perHour < ruleLimits.clipsPerHour.min || perHour > ruleLimits.clipsPerHour.max) {
    errors.clips_per_hour = `Enter ${ruleLimits.clipsPerHour.min} to ${ruleLimits.clipsPerHour.max}.`
  }
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    input: { ...draft, name, conditions: { ...draft.conditions, ...lists, min_viewers, min_minutes_live } },
  }
}

// The label names the control and the hint or error describes it, so a screen reader hears each in its place.
function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactElement<ControlProps> }) {
  const id = useId()
  const note = error || hint ? `${id}-note` : undefined
  return <div className="rule-field">
    <label className="rule-field-label" htmlFor={id}>{label}</label>
    {cloneElement(children, { id, 'aria-describedby': note })}
    {error ? <span id={note}><FieldError message={error} /></span> : hint && <span id={note} className="rule-field-hint">{hint}</span>}
  </div>
}

export function RuleDialog({ rule, profileId, streamers, open, onOpenChange }: {
  rule?: Rule; profileId?: string; streamers: Streamer[]; open: boolean; onOpenChange: (open: boolean) => void
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="border-line-hover bg-popover sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle className="font-medium">{rule ? 'Edit rule' : 'New rule'}</DialogTitle>
        <DialogDescription>When every condition you set holds for a live stream, the rule decides what happens to it. Leave a condition empty to match anything.</DialogDescription>
      </DialogHeader>
      {open && <RuleForm key={rule?.id ?? `new-${profileId ?? 'all'}`} rule={rule} profileId={profileId} streamers={streamers} done={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
}

function RuleForm({ rule, profileId, streamers, done }: { rule?: Rule; profileId?: string; streamers: Streamer[]; done: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(rule, profileId))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { save } = useAutomationCommands()
  const conditions = draft.conditions
  const setConditions = (changes: Partial<Draft['conditions']>) => setDraft((current) => ({ ...current, conditions: { ...current.conditions, ...changes } }))
  const setActions = (changes: Partial<RuleInput['actions']>) => setDraft((current) => ({ ...current, actions: { ...current.actions, ...changes } }))
  const toggle = <T,>(list: T[], value: T) => list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
  const scopeOptions = [{ value: '', label: 'Every watched streamer' }, ...streamers.map((streamer) => ({ value: streamer.id, label: streamer.name }))]

  function submit(event: FormEvent) {
    event.preventDefault()
    const checked = validate(draft)
    setErrors(checked.errors)
    if (checked.input) save.mutate({ input: checked.input, id: rule?.id }, { onSuccess: done })
  }

  return <form className="rule-form" onSubmit={submit} noValidate>
    <div className="rule-grid">
      <Field label="Name" error={errors.name}>
        <Input value={draft.name} maxLength={ruleLimits.nameLength} placeholder="GTA evenings" aria-invalid={Boolean(errors.name)}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </Field>
      <Field label="Applies to">
        <Select aria-label="Applies to" options={scopeOptions} value={draft.profile_id ?? ''}
          onChange={(value) => setDraft({ ...draft, profile_id: value || null })} />
      </Field>
    </div>

    <fieldset className="rule-section">
      <legend>When</legend>
      <div className="rule-grid">
        <div className="rule-field">
          <span className="rule-field-label" id="rule-platforms">Platform</span>
          <div className="rule-chips" role="group" aria-labelledby="rule-platforms">
            {(['youtube', 'twitch'] as const).map((platform) => <button key={platform} type="button" className="rule-chip"
              aria-pressed={conditions.platforms.includes(platform)} onClick={() => setConditions({ platforms: toggle(conditions.platforms, platform) })}>
              {platformNames[platform]}</button>)}
          </div>
          <span className="rule-field-hint">None chosen is both.</span>
        </div>
        <div className="rule-field">
          <span className="rule-field-label" id="rule-days">Days</span>
          <div className="rule-chips" role="group" aria-labelledby="rule-days">
            {dayNames.map((day, index) => <button key={day} type="button" className="rule-chip"
              aria-pressed={conditions.days.includes(index)} onClick={() => setConditions({ days: toggle(conditions.days, index).sort() })}>
              {day}</button>)}
          </div>
          <span className="rule-field-hint">None chosen is every day.</span>
        </div>
        <Field label="Playing" hint="Categories, separated by commas" error={errors.categories_include}>
          <Input value={conditions.categories_include} placeholder="Grand Theft Auto VI" onChange={(event) => setConditions({ categories_include: event.target.value })} />
        </Field>
        <Field label="Not playing" error={errors.categories_exclude}>
          <Input value={conditions.categories_exclude} placeholder="Just Chatting" onChange={(event) => setConditions({ categories_exclude: event.target.value })} />
        </Field>
        <Field label="Title has" hint="Any of these words" error={errors.title_includes}>
          <Input value={conditions.title_includes} onChange={(event) => setConditions({ title_includes: event.target.value })} />
        </Field>
        <Field label="Title doesn’t have" error={errors.title_excludes}>
          <Input value={conditions.title_excludes} placeholder="rerun" onChange={(event) => setConditions({ title_excludes: event.target.value })} />
        </Field>
        <div className="rule-field">
          <span className="rule-field-label">Hours</span>
          <div className="rule-hours">
            <Select aria-label="From" options={startHours} value={conditions.start_hour === null ? anyHour : String(conditions.start_hour)}
              onChange={(value) => setConditions(value === anyHour
                ? { start_hour: null, end_hour: null }
                : { start_hour: Number(value), end_hour: conditions.end_hour ?? Math.min(Number(value) + 4, 24) })} />
            {conditions.start_hour !== null && <>
              <span aria-hidden="true">to</span>
              <Select aria-label="Until" options={endHours} value={String(conditions.end_hour)}
                onChange={(value) => setConditions({ end_hour: Number(value) })} />
            </>}
          </div>
          {errors.hours ? <FieldError message={errors.hours} />
            : <span className="rule-field-hint">{conditions.timezone.replace(/_/g, ' ')} time{conditions.start_hour !== null && conditions.end_hour !== null && conditions.end_hour <= conditions.start_hour ? ', past midnight' : ''}</span>}
        </div>
        <div className="rule-grid rule-grid-tight">
          <Field label="At least viewers" error={errors.min_viewers}>
            <Input inputMode="numeric" value={conditions.min_viewers} placeholder="Any" onChange={(event) => setConditions({ min_viewers: event.target.value })} />
          </Field>
          <Field label="Live for (min)" error={errors.min_minutes_live}>
            <Input inputMode="numeric" value={conditions.min_minutes_live} placeholder="0" onChange={(event) => setConditions({ min_minutes_live: event.target.value })} />
          </Field>
        </div>
      </div>
    </fieldset>

    <fieldset className="rule-section">
      <legend>Then</legend>
      <label className="rule-toggle">
        <span><span className="rule-field-label">Record the stream</span>
          <span className="rule-field-hint">Off keeps it watched only, so a later rule can’t record it either.</span></span>
        <Switch checked={draft.actions.record} onCheckedChange={(record) => setActions({ record })} aria-label="Record the stream" />
      </label>
      {draft.actions.record && <div className="rule-grid rule-grid-three">
        <Field label="Make clips with">
          <Select aria-label="Make clips with" options={clipModes.map((value) => ({ value, label: clipModeLabels[value] }))}
            value={draft.actions.clip_mode} onChange={(value) => setActions({ clip_mode: value as RuleInput['actions']['clip_mode'] })} />
        </Field>
        <Field label="Clips an hour" error={errors.clips_per_hour}>
          <Input inputMode="numeric" value={String(draft.actions.clips_per_hour)}
            onChange={(event) => setActions({ clips_per_hour: Number(event.target.value) })} />
        </Field>
        <Field label="Review">
          <Select aria-label="Review" options={reviewModes.map((value) => ({ value, label: reviewLabels[value] }))}
            value={draft.actions.review} onChange={(value) => setActions({ review: value as RuleInput['actions']['review'] })} />
        </Field>
      </div>}
      {draft.actions.record && <p className="rule-field-hint">Each recording keeps these with the rule. For now, its moments still follow your editor and review settings.</p>}
    </fieldset>

    <CommandError error={save.error} />
    <DialogFooter>
      <Button type="button" variant="outline" onClick={done}>Cancel</Button>
      <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : rule ? 'Save rule' : 'Add rule'}</Button>
    </DialogFooter>
  </form>
}
