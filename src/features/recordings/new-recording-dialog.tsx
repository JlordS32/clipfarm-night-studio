import { useState } from 'react'
import { Plus } from 'lucide-react'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { ScanForm } from './scan-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

// The Find moments form in place, so a recording can be started without leaving the library. Starting one opens
// its page, which closes the dialog with it.
export function NewRecordingDialog() {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button size="sm"><Plus aria-hidden="true" />New recording</Button>
    </DialogTrigger>
    <DialogContent className="border-line-hover bg-popover sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle className="font-medium">New recording</DialogTitle>
        <DialogDescription>Paste a recording link. ClipFarm finds the moments worth clipping, and you pick the ones you like.</DialogDescription>
      </DialogHeader>
      {open && <SectionErrorBoundary what="the scan form"><ScanForm framed={false} /></SectionErrorBoundary>}
    </DialogContent>
  </Dialog>
}
