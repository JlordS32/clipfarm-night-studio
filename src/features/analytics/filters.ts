export const presets = [7, 30, 90] as const
const defaultDays = 30
const dayMs = 86_400_000
export const maxRangeDays = 366
export const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

function dateString(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function shiftDate(date: string, days: number) {
  return dateString(new Date(Date.parse(date) + days * dayMs))
}

export function presetRange(days = defaultDays) {
  const now = new Date()
  const end = dateString(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))
  return { start: shiftDate(end, 1 - days), end }
}

export function validRange(start: string, end: string) {
  const days = (Date.parse(end) - Date.parse(start)) / dayMs + 1
  return days >= 1 && days <= maxRangeDays
}
