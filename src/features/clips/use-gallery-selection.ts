import { useEffect, useRef, useState, type MouseEvent } from 'react'

// Which shown clips are selected, in gallery order, with shift-click selecting the run between two clicks.
export function useGallerySelection(order: string[]) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const anchor = useRef<string>(undefined)

  useEffect(() => {
    if (!selecting) return
    function leave(event: KeyboardEvent) {
      if (event.key === 'Escape') stop()
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [selecting])

  function stop() {
    setSelecting(false)
    setSelected(new Set())
    anchor.current = undefined
  }

  function toggle(id: string, event?: MouseEvent) {
    setSelecting(true)
    setSelected((current) => {
      const next = new Set(current)
      const from = anchor.current === undefined ? -1 : order.indexOf(anchor.current)
      const to = order.indexOf(id)
      if (event?.shiftKey && from >= 0 && to >= 0) {
        for (const each of order.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(each)
      } else if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    anchor.current = id
  }

  // Clips that left the gallery (deleted, filtered out) drop out of the selection.
  const shown = new Set(order)
  const chosen = [...selected].filter((id) => shown.has(id))
  return {
    selecting, chosen, isSelected: (id: string) => selected.has(id) && shown.has(id), toggle, stop,
    start: () => setSelecting(true),
    selectAll: () => setSelected(new Set(order)),
    clear: () => setSelected(new Set()),
    keep: (ids: string[]) => setSelected(new Set(ids)),
  }
}

export type GallerySelection = ReturnType<typeof useGallerySelection>
