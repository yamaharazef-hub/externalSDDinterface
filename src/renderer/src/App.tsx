import { useEffect } from 'react'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { StatusBar } from './components/StatusBar'
import { Explorer } from './components/Explorer'
import { LibraryView } from './components/LibraryView'
import { TransfersView } from './components/TransfersView'
import { TransferDock } from './components/TransferDock'
import { CommandPalette } from './components/CommandPalette'
import { SettingsModal } from './components/SettingsModal'
import { Dialog } from './components/Dialog'
import { ContextMenu } from './components/ContextMenu'
import { Toasts } from './components/Toasts'
import { ErrorBoundary } from './components/ErrorBoundary'
import { selectedEntries, useNexus } from './store'

export default function App(): JSX.Element {
  const view = useNexus((state) => state.view)
  const paletteOpen = useNexus((state) => state.paletteOpen)
  const settingsOpen = useNexus((state) => state.settingsOpen)

  useEffect(() => {
    void useNexus.getState().init()
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      const state = useNexus.getState()
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (mod && event.shiftKey && key === 'p') {
        event.preventDefault()
        state.setPaletteOpen(true)
        return
      }
      if (mod && key === 'k') {
        event.preventDefault()
        state.setPaletteOpen(true)
        return
      }
      if (mod && event.key === ',') {
        event.preventDefault()
        state.setSettingsOpen(true)
        return
      }
      if (event.key === 'Escape') {
        if (state.contextMenu) state.closeContextMenu()
        else if (state.paletteOpen) state.setPaletteOpen(false)
        else if (state.settingsOpen) state.setSettingsOpen(false)
        else if (state.dialog) state.closeDialog()
        return
      }
      if (typing || state.paletteOpen || state.settingsOpen || state.dialog) return
      if (state.view !== 'explorer') return

      const pane = state.panes[state.activePane]
      if (mod && key === 'a') {
        event.preventDefault()
        state.selectAll(state.activePane)
      } else if (mod && key === 'c') {
        event.preventDefault()
        state.copySelection(false)
      } else if (mod && key === 'x') {
        event.preventDefault()
        state.copySelection(true)
      } else if (mod && key === 'v') {
        event.preventDefault()
        void state.paste(state.activePane)
      } else if (mod && event.key === 'Tab') {
        event.preventDefault()
        state.setActivePane(state.activePane === 'left' ? 'right' : 'left')
      } else if (mod && event.key === '\\') {
        event.preventDefault()
        state.toggleDualPane()
      } else if (event.key === 'Delete') {
        event.preventDefault()
        state.deleteSelection(state.activePane)
      } else if (event.key === 'F5') {
        event.preventDefault()
        void state.refresh(state.activePane)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        state.goUp(state.activePane)
      } else if (event.key === 'F2') {
        const selected = selectedEntries(pane)
        if (selected.length === 1) {
          event.preventDefault()
          state.renameEntry(selected[0])
        }
      } else if (event.key === 'Enter') {
        const selected = selectedEntries(pane)
        if (selected.length === 1) {
          event.preventDefault()
          void state.openEntry(state.activePane, selected[0])
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className="app-shell">
      <div className="aurora" />
      <TitleBar />
      <div className="workspace">
        <Sidebar />
        <main className="main">
          {view === 'explorer' && <Explorer />}
          {view === 'library' && <LibraryView />}
          {view === 'transfers' && <TransfersView />}
          <TransferDock />
        </main>
      </div>
      <StatusBar />
      {paletteOpen && <CommandPalette />}
      {settingsOpen && <SettingsModal />}
      <Dialog />
      <ContextMenu />
      <Toasts />
    </div>
  )
}
