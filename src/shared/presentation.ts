export const statusRefreshMs = 5_000

export function label(value: string | null | undefined) {
  return value ? value.replaceAll('_', ' ') : 'Unavailable'
}

// Sentence case for backend codes, like `coverage_gaps` to `Coverage gaps`.
export function sentence(value: string | null | undefined) {
  const text = label(value)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function externalUrl(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
  } catch {
    return undefined
  }
}

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function dateLabel(timestamp: string | null | undefined) {
  if (!timestamp) return 'Unavailable'
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? 'Unavailable' : dateTime.format(date)
}

export function offset(ms: number) {
  const seconds = Math.floor(ms / 1_000)
  const hours = Math.floor(seconds / 3_600)
  const minutes = Math.floor(seconds / 60) % 60
  const remainder = seconds % 60
  return [hours, minutes, remainder].map((unit) => String(unit).padStart(2, '0')).join(':')
}
