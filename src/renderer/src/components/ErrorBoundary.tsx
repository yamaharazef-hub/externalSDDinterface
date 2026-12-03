import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Icon } from './icons'

interface Props {
  children: ReactNode
  label?: string
  onReset?: () => void
}

interface State {
  error: Error | null
}

/**
 * Prevents a single renderer exception from turning the whole window into a
 * blank screen. Users get a readable error and a way to recover.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[NexusDrive] ${this.props.label ?? 'UI'} crashed:`, error, info.componentStack)
  }

  private reset = (): void => {
    this.setState({ error: null })
    this.props.onReset?.()
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="error-boundary">
        <div className="error-boundary-card">
          <div className="error-boundary-icon">
            <Icon name="info" size={22} />
          </div>
          <h1>This view hit an unexpected error</h1>
          <p>
            NexusDrive kept the rest of the window alive. You can retry this view or reload the
            interface.
          </p>
          <pre>{error.message || String(error)}</pre>
          <div className="error-boundary-actions">
            <button className="btn btn-primary" onClick={this.reset}>
              <Icon name="refresh" size={12} /> Retry view
            </button>
            <button className="btn" onClick={() => window.location.reload()}>
              Reload interface
            </button>
          </div>
        </div>
      </div>
    )
  }
}