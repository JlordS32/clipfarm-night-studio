import { cn } from '@/lib/utils'
import { Select as SelectRoot, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export type SelectOption = { value: string; label: string; hint?: string }

type SelectProps = {
  options: SelectOption[]
  id?: string
  name?: string
  placeholder?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  disabled?: boolean
  compact?: boolean
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
}

// Radix reserves the empty string for "no selection", so an option whose value is '' travels under this key.
const emptyValue = '__empty__'
const encode = (value: string) => value === '' ? emptyValue : value
const decode = (value: string) => value === emptyValue ? '' : value

// The app's dropdown: a shadcn Select fed from an options list. With `name` it submits through FormData like a
// native select; wrap it in a <label> or pass aria-label to name it.
export function Select({ options, id, name, placeholder, value: requested, defaultValue, onChange, disabled, compact, className, ...aria }: SelectProps) {
  const value = requested === undefined || options.some(option => option.value === requested)
    ? requested : placeholder ? '' : options[0]?.value
  const toSelectValue = placeholder && !options.some(option => option.value === '')
    ? (value: string) => value
    : encode
  return (
    <SelectRoot name={name} disabled={disabled}
      value={value === undefined ? undefined : toSelectValue(value)}
      defaultValue={value === undefined ? toSelectValue(defaultValue ?? options[0]?.value ?? '') : undefined}
      onValueChange={(next) => onChange?.(decode(next))}>
      <SelectTrigger id={id} {...aria} size={compact ? 'sm' : 'default'}
        className={cn(compact ? 'max-w-40 bg-[var(--workspace-bar)]' : 'mt-1 w-full', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      {/* The list opens under the field's left edge: as wide as the field, or wider for a compact field whose
          options carry hints. */}
      <SelectContent position="popper" align="start"
        className={compact ? 'min-w-(--radix-select-trigger-width) max-w-[min(360px,90vw)]' : 'w-(--radix-select-trigger-width)'}>
        {options.map(option => <SelectItem key={option.value} value={encode(option.value)} description={option.hint}>{option.label}</SelectItem>)}
      </SelectContent>
    </SelectRoot>
  )
}
