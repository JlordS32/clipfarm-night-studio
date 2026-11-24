import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

type State = { error?: Error }

export class SectionErrorBoundary extends Component<{ children: ReactNode; what: string }, State> {
  state: State = {}

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Night Studio section failed', this.props.what, error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <div role="alert" className="grid justify-items-start gap-2 rounded-lg border border-line bg-panel p-3 text-sm">
      <p>Couldn't display {this.props.what}.</p>
      <Button type="button" variant="outline" size="sm" onClick={() => this.setState({ error: undefined })}>Retry</Button>
    </div>
  }
}

// A rendering crash replaces only the page area, keeping the sidebar and banners usable. Keyed by route, so moving
// to another page clears it.
export class PageErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = {}

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Night Studio page crashed', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <section role="alert" className="grid max-w-xl gap-4 rounded-lg border border-line bg-panel p-6">
        <div className="flex items-center gap-2"><AlertCircle className="size-5 text-destructive" aria-hidden="true" /><h1 className="text-xl font-medium">This page hit a problem</h1></div>
        <p className="text-sm text-muted-foreground">Something in the app failed while drawing this page. Your work on the backend is unaffected. Reload to try again, or go back to Find moments.</p>
        <code className="rounded-md bg-ground px-3 py-2 font-mono text-xs text-muted-foreground wrap-anywhere">{error.message}</code>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => window.location.reload()}>Reload page</Button>
          <Button variant="outline" asChild><a href="/">Back to Find moments</a></Button>
        </div>
      </section>
    )
  }
}
