import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import './skeleton.css'

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('skeleton relative block overflow-hidden rounded', className)} />
}

export function Loading({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <div role="status" className={className}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true">{children}</div>
  </div>
}

export function SkeletonRows({ count = 3, className }: { count?: number; className?: string }) {
  return <div className={cn('divide-y divide-line', className)}>
    {Array.from({ length: count }, (_, index) => <div key={index} className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-3 w-3/4 max-w-56" />
        <Skeleton className="h-2.5 w-1/2 max-w-32" />
      </div>
      <Skeleton className="h-3 w-12 sm:w-20" />
    </div>)}
  </div>
}
