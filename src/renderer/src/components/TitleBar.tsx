import { Icon } from './icons'
import { useNexus, type ViewId } from '../store'

const NAV_ITEMS: { id: ViewId; label: string; icon: string }[] = [
  { id: 'explorer', label: 'Explorer', icon: 'folder' },
  { id: 'library', label: 'Smart Library', icon: 'library' },
  { id: 'transfers', label: 'Transfers', icon: 'activity' }
]

export function TitleBar(): JSX.Element {
  const view = useNexus((state) => state.view)
  const setView = useNexus((state) => state.setView)
  const setPaletteOpen = useNexus((state) => state.setPaletteOpen)
  const setSettingsOpen = useNexus((state) => state.setSettingsOpen)
  const toggleDualPane = useNexus((state) => state.toggleDualPane)
  const dualPane = useNexus((state) => state.dualPane)
  const transfers = useNexus((state) => state.transfers)

  const activeTransfers = Object.values(transfers).filter(
    (transfer) => !['done', 'error', 'canceled'].includes(transfer.phase)
  ).length

  return (
    <header className="titlebar">
      <div className="brand">
        <span className="brand-mark">
          <Icon name="logo" size={16} />
        </span>
        <span>
          NEXUS<span className="brand-accent">//</span>DRIVE
        </span>
      </div>

      <nav className="titlebar-nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`nav-button ${view === item.id ? 'active' : ''}`}
            onClick={() => setView(item.id)}
          >
            <Icon name={item.icon} size={13} />
            {item.label}
            {item.id === 'transfers' && activeTransfers > 0 && (
              <span className="badge">{activeTransfers}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="titlebar-spacer" />

      <button className="command-trigger" onClick={() => setPaletteOpen(true)}>
        <Icon name="search" size={13} />
        <span>Quick open, commands…</span>
        <kbd>Ctrl K</kbd>
      </button>

      {view === 'explorer' && (
        <button
          className={`icon-button ${dualPane ? 'active' : ''}`}
          title="Toggle dual pane (Ctrl+\)"
          onClick={toggleDualPane}
        >
          <Icon name="columns" size={15} />
        </button>
      )}
      <button className="icon-button" title="Settings (Ctrl+,)" onClick={() => setSettingsOpen(true)}>
        <Icon name="settings" size={15} />
      </button>

      <div className="window-controls">
        <button className="window-button" title="Minimize" onClick={() => window.nexus.window.minimize()}>
          <Icon name="minus" size={14} />
        </button>
        <button className="window-button" title="Maximize" onClick={() => window.nexus.window.maximize()}>
          <Icon name="square" size={12} />
        </button>
        <button
          className="window-button close"
          title="Close"
          onClick={() => window.nexus.window.close()}
        >
          <Icon name="x" size={14} />
        </button>
      </div>
    </header>
  )
}