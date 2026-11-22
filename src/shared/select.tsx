import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

export type SelectOption = { value: string; label: string; hint?: string }

type SelectProps = {
  options: SelectOption[]
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  disabled?: boolean
  compact?: boolean
  className?: string
  'aria-label'?: string
}

const typeaheadResetMs = 600

// A select-only combobox in the Carbon style. Wrap it in a <label> to name it; a hidden input
// carries the value so uncontrolled forms read it through FormData like a native select.
export function Select({ options, name, value, defaultValue, onChange, disabled, compact, className, ...aria }: SelectProps) {
  const id = useId()
  const listId = `${id}-list`
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const [internal, setInternal] = useState(defaultValue ?? options[0]?.value ?? '')
  const current = value ?? internal
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === current))
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const selected = options[selectedIndex]

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, id])

  function show() {
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    if (!option) return
    setOpen(false)
    button.current?.focus()
    if (option.value === current) return
    if (value === undefined) setInternal(option.value)
    onChange?.(option.value)
  }

  function typeahead(key: string) {
    const now = Date.now()
    typed.current = { text: (now - typed.current.at > typeaheadResetMs ? '' : typed.current.text) + key.toLowerCase(), at: now }
    const match = options.findIndex(option => option.label.toLowerCase().startsWith(typed.current.text))
    if (match < 0) return
    if (open) setActiveIndex(match)
    else choose(match)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1
    const moves: Record<string, () => void> = {
      ArrowDown: () => open ? setActiveIndex(Math.min(last, activeIndex + 1)) : show(),
      ArrowUp: () => open ? setActiveIndex(Math.max(0, activeIndex - 1)) : show(),
      Home: () => open && setActiveIndex(0),
      End: () => open && setActiveIndex(last),
      Enter: () => open ? choose(activeIndex) : show(),
      ' ': () => open ? choose(activeIndex) : show(),
      Escape: () => setOpen(false),
    }
    if (moves[event.key]) {
      if (event.key !== 'Escape' || open) event.preventDefault()
      moves[event.key]()
    } else if (event.key === 'Tab') {
      setOpen(false)
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeahead(event.key)
    }
  }

  return (
    <div ref={root} className={`select${compact ? ' compact' : ''}${className ? ` ${className}` : ''}`}>
      {name && <input type="hidden" name={name} value={current} />}
      <button ref={button} type="button" role="combobox" className="select-trigger" disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={aria['aria-label']}
        aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined}
        onClick={() => open ? setOpen(false) : show()} onKeyDown={keyDown}>
        <span className="select-value" title={selected?.hint ? `${selected.label} (${selected.hint})` : undefined}>{selected?.label ?? ''}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="select-chevron"><path d="M4 6l4 4 4-4" /></svg>
      </button>
      {open && <ul id={listId} role="listbox" className="select-list" aria-label={aria['aria-label']}>
        {options.map((option, index) => (
          <li key={option.value} id={`${id}-option-${index}`} role="option" aria-selected={index === selectedIndex}
            className={index === activeIndex ? 'active' : undefined}
            onPointerEnter={() => setActiveIndex(index)}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(index)}>
            <span>{option.label}{option.hint && <small>{option.hint}</small>}</span>
            {index === selectedIndex && <svg aria-hidden="true" viewBox="0 0 16 16" className="select-check"><path d="M3.5 8.5l3 3 6-7" /></svg>}
          </li>
        ))}
      </ul>}
    </div>
  )
}
