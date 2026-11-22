import type { ReactNode } from 'react'
import { Link } from 'react-router'

export function DrillDown({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-ink" to={to}>
    {children}<span className="translate-y-px text-sm leading-none" aria-hidden="true">›</span>
  </Link>
}

export function Metric({ title, value, detail, tone, to, link }: {
  title: string; value: string; detail?: string; tone?: 'live' | 'wait' | 'active'; to: string; link: string;
}) {
  return (
    <section className="min-w-0 py-3 sm:px-5 sm:first:pl-0">
      <h2 className="text-xs font-medium text-muted-foreground">{title}</h2>
      <p className="mt-1 flex items-baseline gap-2 text-base font-medium tracking-tight">
        {tone && <span className="status-dot self-center" data-tone={tone} aria-hidden="true" />}
        <span>{value}</span>
      </p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
      <div className="mt-1.5"><DrillDown to={to}>{link}</DrillDown></div>
    </section>
  )
}
