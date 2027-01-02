import { Component, type ReactNode } from 'react'

import { texts } from '../shared/i18n/es'
import { Button } from '../shared/ui/controls'
import { Page } from '../shared/ui/layout'

/**
 * Una pantalla que falla no deja la página en blanco: el menú sigue disponible. También
 * ocurre al actualizar el servidor, cuando una parte antigua ya no se puede descargar.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Page title={texts.crash.title}>
        <div role="alert" className="space-y-4">
          <p>{texts.crash.hint}</p>
          <Button onClick={() => window.location.reload()}>{texts.crash.reload}</Button>
        </div>
      </Page>
    )
  }
}
