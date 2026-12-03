import { formatBytes, usageRatio } from '@shared/format'
import { Icon } from './icons'
import { useNexus, type PaneId } from '../store'

const SHORTCUTS: { label: string; keys: string }[] = [
  { label: 'Command palette', keys: 'Ctrl K' },
  { label: 'Copy / cut / paste', keys: 'Ctrl C / X / V' },
  { label: 'Switch active pane', keys: 'Ctrl Tab' },
  { label: 'Toggle dual pane', keys: 'Ctrl \\' },
  { label: 'Select all', keys: 'Ctrl A' },
  { label: 'Rename selection', keys: 'F2' },
  { label: 'Delete to Recycle Bin', keys: 'Del' },
  { label: 'Refresh folder', keys: 'F5' }
]

export function Welcome({ pane }: { pane: PaneId }): JSX.Element {
  const drives = useNexus((state) => state.drives)
  const navigate = useNexus((state) => state.navigate)
  const platform = useNexus((state) => state.platform)
  const setView = useNexus((state) => state.setView)

  return (
    <div className="hero">
      <div className="hero-inner">
        <div className="hero-eyebrow">
          <span className="status-dot" />
          {platform?.isWindows
            ? 'Drive watcher active · auto-open armed'
            : 'Manual mode · OS default mounting'}
        </div>
        <h1>Workspace overview</h1>
        <p>
          {platform?.isWindows
            ? 'Connect an external SSD, HDD or USB stick and NexusDrive opens automatically. Browse two locations side by side, move files with drag and drop, and index a drive into a searchable smart library.'
            : 'NexusDrive leaves mounting to your operating system. Open a volume below to browse it with the dual-pane console — your OS file manager remains the default.'}
        </p>

        <div className="hero-section-title">Volumes</div>
        <div className="hero-drives">
          {drives.map((drive) => (
            <button key={drive.id} className="hero-drive" onClick={() => navigate(pane, drive.root)}>
              <span className="drive-icon">
                <Icon
                  name={drive.kind === 'removable' ? 'usb' : 'hardDrive'}
                  size={16}
                  style={{ color: 'var(--cyan)' }}
                />
              </span>
              <span style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    display: 'block',
                    fontWeight: 600,
                    fontSize: 12.5,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {drive.name}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9.5,
                    color: 'var(--text-faint)',
                    marginTop: 3
                  }}
                >
                  {drive.id} · {formatBytes(drive.freeBytes)} free of {formatBytes(drive.totalBytes)}
                </span>
                <span
                  className="capacity-track"
                  style={{ display: 'block', marginTop: 8 }}
                  title={`${Math.round(usageRatio(drive) * 100)}% used`}
                >
                  <span
                    className={`capacity-fill ${usageRatio(drive) > 0.9 ? 'hot' : ''}`}
                    style={{ display: 'block', width: `${Math.max(2, usageRatio(drive) * 100)}%` }}
                  />
                </span>
              </span>
            </button>
          ))}
          {drives.length === 0 && (
            <div className="drive-sub" style={{ padding: '6px 2px', lineHeight: 1.6 }}>
              No volumes detected. If your external drive is missing, confirm it has a drive letter
              in Windows Disk Management, then refresh.
            </div>
          )}
        </div>

        <div className="hero-actions">
          <button className="btn btn-primary" onClick={() => setView('library')}>
            <Icon name="library" size={13} />
            Smart Library
          </button>
          <button className="btn" onClick={() => useNexus.getState().setPaletteOpen(true)}>
            <Icon name="command" size={13} />
            Command palette
            <span className="kbd">Ctrl K</span>
          </button>
        </div>

        <div className="hero-section-title">Keyboard</div>
        <div className="shortcut-grid">
          {SHORTCUTS.map((shortcut) => (
            <div className="shortcut" key={shortcut.label}>
              <span>{shortcut.label}</span>
              <kbd>{shortcut.keys}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}