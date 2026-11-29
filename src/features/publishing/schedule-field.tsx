import { DatePicker } from '../../shared/date-picker'
import { Select } from '../../shared/select'

const minutesPerSlot = 15
const slotsPerDay = (24 * 60) / minutesPerSlot
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const momentLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
const zoneName = Intl.DateTimeFormat().resolvedOptions().timeZone

// Every quarter hour of a day, labelled in the browser's own clock style (7:15 pm or 19:15).
const timeOptions = Array.from({ length: slotsPerDay }, (_, slot) => {
  const hours = Math.floor(slot * minutesPerSlot / 60)
  const minutes = (slot * minutesPerSlot) % 60
  const value = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  return { value, label: timeLabel.format(new Date(2000, 0, 1, hours, minutes)) }
})

// When a clip goes out: now, or a date and quarter-hour in the owner's time zone.
export function ScheduleField({ scheduling, onSchedulingChange, publishAt, onPublishAtChange, earliestDate }: {
  scheduling: boolean; onSchedulingChange: (scheduling: boolean) => void
  publishAt: string; onPublishAtChange: (value: string) => void; earliestDate: string
}) {
  const [date, time] = publishAt.split('T')
  const moment = new Date(publishAt)
  return <fieldset className="grid gap-2">
    <legend className="mb-2 text-sm">When</legend>
    <div className="schedule-choice" role="radiogroup" aria-label="When">
      <button type="button" role="radio" aria-checked={!scheduling} onClick={() => onSchedulingChange(false)}>Publish now</button>
      <button type="button" role="radio" aria-checked={scheduling} onClick={() => onSchedulingChange(true)}>Schedule</button>
    </div>
    {scheduling && <div className="grid gap-2">
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
        <DatePicker aria-label="Publish date" value={date} min={earliestDate} onChange={(value) => onPublishAtChange(`${value}T${time}`)} />
        <Select aria-label="Publish time" value={time} options={timeOptions} onChange={(value) => onPublishAtChange(`${date}T${value}`)} className="mt-0" />
      </div>
      <p className="text-xs text-muted-foreground">
        {Number.isNaN(moment.getTime()) ? 'Choose a date and time' : `Goes out ${momentLabel.format(moment)}, ${zoneName} time`}. Keep ClipFarm running until then.
      </p>
    </div>}
  </fieldset>
}
