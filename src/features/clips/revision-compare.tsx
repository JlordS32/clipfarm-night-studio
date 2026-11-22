import { useState } from 'react'
import { Columns2, X } from 'lucide-react'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { ClipDetail } from './api'
import { revisionNumber } from './presentation'
import { ClipVideo, EditorialDetails } from './revision-preview'

export function RevisionCompare({ clip, title, onOpen }: { clip: ClipDetail; title?: string; onOpen: () => void }) {
  const ordered = clip.revisions.toSorted((a, b) => a.revision - b.revision)
  const [left, setLeft] = useState(ordered.at(-2)?.id ?? ordered[0].id)
  const [right, setRight] = useState(clip.current_revision_id)
  const options = ordered.map(item => ({
    value: String(item.id),
    label: `Revision ${revisionNumber(item.revision)}${item.id === clip.current_revision_id ? ' (current)' : ''}`,
  }))

  return (
    <Dialog onOpenChange={(open) => { if (open) onOpen() }}>
      <DialogTrigger asChild>
        <Button className="justify-self-start" variant="outline" type="button" size="sm">
          <Columns2 aria-hidden="true" />Compare revisions
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="clip-compare-dialog max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden border-line bg-panel p-0 sm:max-w-4xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <DialogHeader className="min-w-0 gap-1.5 text-left">
            <DialogTitle className="text-xl">Compare revisions</DialogTitle>
            <DialogDescription className="wrap-anywhere">{title || 'Choose the revisions to compare.'}</DialogDescription>
          </DialogHeader>
          <DialogClose asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Close"><X aria-hidden="true" /></Button>
          </DialogClose>
        </div>
        <div className="grid min-h-0 content-start gap-5 overflow-y-auto overscroll-contain p-5 sm:grid-cols-2 sm:gap-6 sm:p-6">
          {[{ id: left, set: setLeft, name: 'Left revision' }, { id: right, set: setRight, name: 'Right revision' }].map(side => {
            const item = ordered.find(revision => revision.id === side.id)
            return <div className="grid min-w-0 content-start gap-3" key={side.name} role="group" aria-label={side.name}>
              <Select aria-label={side.name} value={String(side.id)} options={options} onChange={(value) => side.set(Number(value))} className="mt-0" />
              {item && <div className="clip-stage">
                <ClipVideo key={item.id} id={item.artifact_id} title={`Revision ${revisionNumber(item.revision)} render`} />
              </div>}
              {item && <EditorialDetails revision={item} className="px-1" />}
            </div>
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
