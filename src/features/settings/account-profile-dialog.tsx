import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { CommandError } from '../../shared/feedback'
import type { CredentialMode, EditorialProvider } from './editorial-api'

export function LoginCommand({ provider, mode }: { provider: EditorialProvider['provider']; mode: CredentialMode }) {
  return <code className="break-words text-foreground">clipfarm editorial-auth {provider} login --profile {mode}</code>
}

export function AccountProfileDialog({ provider, name, target, onOpenChange, pending, checking, error, onSwitch }: {
  provider: EditorialProvider; name: string; target: CredentialMode | null; onOpenChange: (open: boolean) => void
  pending: boolean; checking: boolean; error: unknown; onSwitch: (mode: CredentialMode) => void
}) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={pending || checking} aria-label={`Switch account for ${name}`}>
          Switch account
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Switch {name} account</DialogTitle>
          <DialogDescription>
            {target === 'dedicated' ? 'Use a separate account for ClipFarm.' : 'Use the account signed in to the terminal CLI.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm">
          <p className="text-muted-foreground">
            {target === 'dedicated' ? 'To set up the separate account, run this from the ClipFarm backend folder.'
              : 'To replace the separate login with another account, run this from the ClipFarm backend folder.'}
          </p>
          <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
            <LoginCommand provider={provider.provider} mode="dedicated" />
          </div>
          <CommandError error={error} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={pending || target === null} onClick={() => target && onSwitch(target)}>
            {pending ? 'Switching…' : target === 'dedicated' ? 'Use separate account' : 'Use terminal account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
