import { formatBytes, formatSpeed } from '@shared/format'
import { Icon } from './icons'
import { useNexus } from '../store'

export function TransferDock(): JSX.Element | null {
  const transfers = useNexus((state) => state.transfers)
  const view = useNexus((state) => state.view)
  const setView = useNexus((state) => state.setView)

  const active = Object.values(transfers).filter(
    (transfer) => !['done', 'error', 'canceled'].includes(transfer.phase)
  )
  if (active.length === 0 || view === 'transfers') return null

  const totalBytes = active.reduce((sum, transfer) => sum + transfer.totalBytes, 0)
  const transferred = active.reduce((sum, transfer) => sum + transfer.transferredBytes, 0)
  const speed = active.reduce((sum, transfer) => sum + transfer.bytesPerSecond, 0)
  const progress = totalBytes > 0 ? Math.min(1, transferred / totalBytes) : 0
  const current = active.find((transfer) => transfer.currentFile) ?? active[0]

  return (
    <div className="transfer-dock" onClick={() => setView('transfers')}>
      <div className="transfer-dock-top">
        <span className="drive-icon">
          <Icon name="activity" size={15} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="transfer-dock-title">
            {active.length} transfer{active.length > 1 ? 's' : ''} in progress
          </div>
          <div className="transfer-dock-sub" style={{ direction: 'rtl', textAlign: 'left' }}>
            {current?.currentFile || 'Preparing…'}
          </div>
        </div>
        <span className="badge">{Math.round(progress * 100)}%</span>
      </div>
      <div className="progress-track">
        <div className="progress-fill animated" style={{ width: `${Math.max(2, progress * 100)}%` }} />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 8,
          fontFamily: 'var(--font-mono)',
          fontSize: 9.5,
          color: 'var(--text-faint)'
        }}
      >
        <span>
          {formatBytes(transferred)} / {formatBytes(totalBytes)}
        </span>
        <span>{formatSpeed(speed)}</span>
      </div>
    </div>
  )
}
