import { Component, type ReactNode } from 'react';

/** a render error would otherwise leave a blank page: show it */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return <pre style={{ color: 'crimson', margin: 24, whiteSpace: 'pre-wrap' }}>{this.state.error.stack ?? String(this.state.error)}</pre>;
    }
    return this.props.children;
  }
}
