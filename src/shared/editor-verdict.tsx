import { type EditorialVerdict, verdictHeading } from './editorial'

export function EditorVerdict({ verdict, compact = false }: { verdict: EditorialVerdict, compact?: boolean }) {
  const concerns = verdict.concerns ?? []
  if (compact) return <p className="line-clamp-2 text-xs text-muted-foreground" title={verdict.reason}>{verdict.reason}</p>
  return (
    <div className="editor-verdict grid gap-1.5">
      <p className="text-xs font-medium text-muted-foreground">{verdictHeading(verdict)}</p>
      <p className="text-sm leading-relaxed">{verdict.reason}</p>
      {concerns.length > 0 && <ul className="grid gap-1 text-sm text-muted-foreground">
        {concerns.map((concern) => <li className="editor-concern" key={concern}>{concern}</li>)}
      </ul>}
    </div>
  )
}
