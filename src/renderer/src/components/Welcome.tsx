import { formatBytes, usageRatio } from '@shared/format'
import { Icon } from './icons'
import { useNexus, type PaneId } from '../store'

export function Welcome({ pane }: { pane: PaneId }): JSX.Element {
  const drives = useNexus((state) => state.drives)
  const navigate = useNexus((state) => state.navigate)
  const platform = useNexus((state) => state.platform)
  const setView = useNexus((state) => state.setView)

  return (
    <div className="hero">
      <span className="hero-badge">
        <Icon name="sparkles" size={12} />
        {platform?.isWindows ? 'Auto-open armed' : 'Cross-platform companion'}
      </span>
      <h1>Your drives. Reimagined.</h1>
      <p>
        {platform?.isWindows
          ? 'Connect any external SSD, HDD or USB stick and NexusDrive opens automatically. Drag between panes, paste with Ctrl+V, and let the smart library organize everything.'
          : 'NexusDrive leaves mounting to your operating system. Open a volume below to browse it with the same dual-pane console — your OS file manager stays the default.'}
      </p>
      <div className="hero-drives">
        {drives.map((drive) => (
          <button key={drive.id} className="hero-drive" onClick={() => navigate(pane, drive.root)}>
            <Icon
              name={drive.kind === 'removable' ? 'usb' : 'hardDrive'}
              size={18}
              style={{ color: 'var(--cyan)' }}
            />
            <span style={{ textAlign: 'left' }}>
              <span style={{ display: 'block', fontWeight: 600, fontSize: 12.5 }}>{drive.name}</span>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 9.5,
                  color: 'var(--text-faint)',
                  marginTop: 2
                }}
              >
                {drive.id} · {formatBytes(drive.freeBytes)} free of {formatBytes(drive.totalBytes)}
              </span>
            </span>
            <span
              className="capacity-track"
              style={{ width: 44, marginLeft: 6, flexShrink: 0 }}
              title={`${Math.round(usageRatio(drive) * 100)}% used`}
            >
              <span
                className="capacity-fill"
                style={{ display: 'block', width: `${usageRatio(drive) * 100}%` }}
              />
            </span>
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <button className="btn" onClick={() => setView('library')}>
          <Icon name="library" size={13} />
          Smart Library
        </button>
        <button className="btn" onClick={() => useNexus.getState().setPaletteOpen(true)}>
          <Icon name="command" size={13} />
          Command palette
          <span className="kbd">Ctrl K</span>
        </button>
      </div>
    </div>
  )
}