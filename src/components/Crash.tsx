import { Component, type ReactNode } from 'react'
import { reportError } from '../lib/errors'

/** If a page crashes, show a friendly message (and send the error to the admin) instead of a blank screen. */
export class Crash extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error) { reportError(err, 'page') }
  render() {
    if (!this.state.err) return this.props.children
    return <div className="crash">
      <h2>Something went wrong on this page</h2>
      <p>Sorry! The problem has been sent to your teacher automatically. Your saved progress is safe.</p>
      <p className="muted small">कुछ गड़बड़ हो गई। समस्या अपने-आप सर को भेज दी गई है। आपकी प्रगति सुरक्षित है।</p>
      <div className="row gap"><button className="btn primary" onClick={() => location.reload()}>Reload the page</button>
        <button className="btn ghost" onClick={() => { location.hash = ''; location.reload() }}>Go to Home</button></div>
    </div>
  }
}
