import { Component, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props { children: ReactNode }
interface State { hasError: boolean }

// Last-resort boundary: a render crash in any page shows a recoverable
// state instead of a white screen. API errors are handled per-component.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    console.error('UI error boundary caught:', error)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
        <AlertTriangle className="h-10 w-10 text-red-500" />
        <h1 className="text-xl font-bold text-ink-900">Something went wrong</h1>
        <p className="text-sm text-ink-600">An unexpected error occurred. Please try again.</p>
        <Button variant="outline" size="sm" onClick={() => { this.setState({ hasError: false }); window.location.assign('/') }}>
          <RefreshCw className="h-4 w-4" /> Back to home
        </Button>
      </div>
    )
  }
}
