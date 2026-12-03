import { formatBytes } from '@shared/format'
import { Icon } from './icons'
import { activePane, selectedEntries, useNexus } from '../store'
import { UI_REVISION } from '../lib/build'

export function StatusBar(): JSX.Element {
  const state = useNexus()
  const pane = activePane(state)
  const selected = selectedEntries(pane)
  const selectedBytes = selected.reduce((sum, entry) => sum + entry.size, 0)
  const drive = state.drives.find((candidate) =>
    pane.path?.toLowerCase().startsWith(candidate.root.toLowerCase())
  )

  return (
    <footer className="statusbar">
      <span className="status-item">
        <span className="status-dot" />
        {state.platform?.isWindows ? 'WATCHER' : 'MANUAL'}
      </span>
      {state.config?.gameMode && (
        <span className="status-item" style={{ color: 'var(--amber)' }}>
          GAME MODE
        </span>
      )}
      <span className="status-item">{pane.path ?? 'No folder open'}</span>
      {pane.path && <span className="status-item">{pane.entries.length.toLocaleString()} items</span>}
      {selected.length > 0 && (
        <span className="status-item">
          {selected.length} selected · {formatBytes(selectedBytes)}
        </span>
      )}
      {state.clipboard && (
        <span className="status-item">
          <Icon name={state.clipboard.mode === 'cut' ? 'cut' : 'copy'} size={10} />
          {state.clipboard.paths.length} in clipboard
        </span>
      )}
      <span className="status-spacer" />
      {drive && (
        <span className="status-item">
          {drive.name} · {formatBytes(drive.freeBytes)} free
        </span>
      )}
      <span className="status-item">NexusDrive v{state.platform?.version ?? '1.0.0'}</span>
    </footer>
  )
}