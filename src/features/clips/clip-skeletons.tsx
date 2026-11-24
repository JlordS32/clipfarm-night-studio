import { Loading, Skeleton } from '../../shared/skeleton'

export function PosterSkeletons({ density, gallery = false, count = 6 }: {
  density?: string; gallery?: boolean; count?: number
}) {
  return <Loading label="Loading clips…">
    <ul className={gallery ? 'clip-posters gallery-posters' : 'clip-posters'} data-density={density}>
      {Array.from({ length: count }, (_, index) => <li key={index} className="clip-poster">
        <div className="clip-frame"><div className="absolute inset-0"><Skeleton className="size-full" /></div></div>
        <span className="clip-caption py-1"><Skeleton className="h-2.5 w-1/3" /><Skeleton className="h-3 w-3/4" /></span>
      </li>)}
    </ul>
  </Loading>
}

export function ClipQueueSkeleton({ count = 5 }: { count?: number }) {
  return <Loading label="Loading clips…">
    <ul className="divide-y divide-line">
      {Array.from({ length: count }, (_, index) => <li key={index} className="clip-row">
        <div className="clip-frame"><div className="absolute inset-0"><Skeleton className="size-full" /></div></div>
        <span className="clip-caption"><Skeleton className="h-3 w-4/5" /><Skeleton className="h-2.5 w-2/5" /></span>
      </li>)}
    </ul>
  </Loading>
}

export function ClipReviewSkeleton() {
  return <Loading label="Loading revision…">
    <div className="panel grid gap-4">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="mx-auto aspect-[9/16] max-h-[55vh] w-full max-w-72" />
      <Skeleton className="h-8 w-2/3" />
    </div>
  </Loading>
}
