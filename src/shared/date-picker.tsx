import { useState } from 'react'
import { Popover } from 'radix-ui'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const daysPerWeek = 7
const weeksShown = 6
// Weeks start on Monday, as Australian calendars do.
const weekStart = 1
const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const fieldDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const weekdayName = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

const pad = (value: number) => String(value).padStart(2, '0')
const toIso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
function fromIso(value: string | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined
}

// The 42 days shown for a month: from the Monday on or before the 1st, so every week row is whole.
function monthDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const lead = (first.getDay() - weekStart + daysPerWeek) % daysPerWeek
  return Array.from({ length: daysPerWeek * weeksShown },
    (_, index) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + index))
}

type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  className?: string
  'aria-label'?: string
}

// The app's date field: a trigger styled like the Select field that opens a month calendar in the popover theme.
// Values are local calendar dates as YYYY-MM-DD, the same as a native date input.
export function DatePicker({ value, onChange, min, max, className, ...aria }: DatePickerProps) {
  const selected = fromIso(value)
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => selected ?? new Date())
  const [today] = useState(() => toIso(new Date()))
  const weekdays = monthDays(new Date(2024, 0, 1)).slice(0, daysPerWeek)
  const outOfRange = (iso: string) => Boolean((min && iso < min) || (max && iso > max))

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (next && selected) setMonth(selected) }}>
      <Popover.Trigger asChild>
        <button type="button" aria-label={aria['aria-label']}
          className={cn('flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm outline-none transition-[color,box-shadow] hover:border-line-hover focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-primary', className)}>
          <span className={cn('tabular-nums', !selected && 'text-muted-foreground')}>{selected ? fieldDate.format(selected) : 'Choose a date'}</span>
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6}
          className="z-50 w-72 rounded-lg border border-line-hover bg-popover p-3 text-popover-foreground shadow-[0_12px_32px_rgba(0,0,0,.45)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Previous month"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="size-4" /></button>
            <span className="text-sm font-medium" aria-live="polite">{monthTitle.format(month)}</span>
            <button type="button" className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Next month"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="size-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center" role="grid" aria-label={monthTitle.format(month)}>
            {weekdays.map((day) => <span key={day.getDay()} className="pb-1 text-xs text-muted-foreground" aria-hidden="true">{weekdayName.format(day)}</span>)}
            {monthDays(month).map((day) => {
              const iso = toIso(day)
              const inMonth = day.getMonth() === month.getMonth()
              const isSelected = iso === value
              return <button key={iso} type="button" disabled={outOfRange(iso)} aria-label={dayLabel.format(day)} aria-pressed={isSelected}
                onClick={() => { onChange(iso); setOpen(false) }}
                className={cn('h-8 rounded-md text-sm tabular-nums outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30',
                  !inMonth && 'text-muted-foreground/60',
                  iso === today && !isSelected && 'ring-1 ring-line-hover',
                  isSelected && 'bg-primary font-medium text-primary-foreground hover:bg-primary')}>
                {day.getDate()}
              </button>
            })}
          </div>
          <div className="mt-2 flex justify-end">
            <button type="button" className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-ink"
              disabled={outOfRange(today)} onClick={() => { onChange(today); setOpen(false) }}>Today</button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
