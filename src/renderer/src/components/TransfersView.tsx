import { formatBytes, formatDuration, formatSpeed } from '@shared/format'
import type { TransferProgress } from '@shared/types'
import { Icon } from './icons'
import { useNexus } from '../store'

function ratio(transfer: TransferProgress): number {
  if (transfer.phase === 'done') return 1
  if (transfer.totalBytes > 0) return Math.min(1, transfer.transferredBytes / transfer.totalBytes)
  if (transfer.totalFiles > 0) return Math.min(1, transfer.completedFiles / transfer.totalFiles)
  return 0
}

function phaseLabel(transfer: TransferProgress): string {
  switch (transfer.phase) {
    case 'queued':
      return 'Queued'
    case 'scanning':
      return 'Scanning source…'
    case 'copying':
      return transfer.move ? 'Moving' : 'Copying'
    case 'verifying':
      return 'Finalizing'
    case 'done':
      return 'Complete'
    case 'canceled':
      return 'Canceled'
    case 'error':
      return 'Failed'
    default:
      return transfer.phase
  }
}

export function TransfersView(): JSX.Element {
  const transfers = useNexus((state) => state.transfers)
  const removeTransfer = useNexus((state) => state.removeTransfer)
  const cancelTransfer = useNexus((state) => state.cancelTransfer)

  const list = Object.values(transfers).sort((a, b) => {
    const activeA = ['done', 'error', 'canceled'].includes(a.phase) ? 1 : 0
    const activeB = ['done', 'error', 'canceled'].includes(b.phase) ? 1 : 0
    if (activeA !== activeB) return activeA - activeB
    return b.startedAt - a.startedAt
  })

  const active = list.filter((transfer) => !['done', 'error', 'canceled'].includes(transfer.phase))
  const finished = list.filter((transfer) => ['done', 'error', 'canceled'].includes(transfer.phase))

  const renderTransfer = (transfer: TransferProgress): JSX.Element => {
    const progress = ratio(transfer)
    const remainingBytes = Math.max(0, transfer.totalBytes - transfer.transferredBytes)
    const eta = transfer.bytesPerSecond > 0 ? remainingBytes / transfer.bytesPerSecond : NaN
    const isActive = !['done', 'error', 'canceled'].includes(transfer.phase)
    return (
      <div className="transfer-card" key={transfer.id}>
        <div className="transfer-card-top">
          <span
            className="drive-icon"
            style={{
              color:
                transfer.phase === 'done'
                  ? 'var(--green)'
                  : transfer.phase === 'error'
                    ? 'var(--red)'
                    : 'var(--cyan)'
            }}
          >
            <Icon
              name={transfer.phase === 'done' ? 'check' : transfer.phase === 'error' ? 'info' : 'activity'}
              size={15}
            />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="transfer-card-title">
              {phaseLabel(transfer)} · {transfer.completedFiles}/{transfer.totalFiles || '—'}{' '}
              files
            </div>
            <div className="transfer-card-meta">
              {transfer.sources.join(', ')} → {transfer.destDir}
            </div>
          </div>
          {isActive ? (
            <button className="btn" onClick={() => void cancelTransfer(transfer.id)}>
              <Icon name="x" size={11} /> Cancel
            </button>
          ) : (
            <button className="btn" onClick={() => removeTransfer(transfer.id)}>
              <Icon name="trash" size={11} /> Clear
            </button>
          )}
        </div>
        <div className="progress-track">
          <div
            className={`progress-fill ${isActive ? 'animated' : ''} ${
              transfer.phase === 'done' ? 'done' : transfer.phase === 'error' ? 'error' : ''
            }`}
            style={{ width: `${Math.max(2, progress * 100)}%` }}
          />
        </div>
        <div className="transfer-stats">
          <span>
            {formatBytes(transfer.transferredBytes)} / {formatBytes(transfer.totalBytes)}
          </span>
          <span>{Math.round(progress * 100)}%</span>
          {isActive && <span>{formatSpeed(transfer.bytesPerSecond)}</span>}
          {isActive && <span>ETA {formatDuration(eta)}</span>}
          {transfer.error && <span style={{ color: 'var(--red)' }}>{transfer.error}</span>}
          <span style={{ marginLeft: 'auto' }}>
            {transfer.move ? 'MOVE' : 'COPY'} ·{' '}
            {new Date(transfer.startedAt).toLocaleTimeString()}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="transfers-view">
      <div className="view-header">
        <div>
          <h1 className="view-title">Transfer Center</h1>
          <div className="view-subtitle">
            {active.length} active · {finished.length} completed · queued copies run 4 streams in
            parallel
          </div>
        </div>
        {finished.length > 0 && (
          <button
            className="btn"
            onClick={() => finished.forEach((transfer) => removeTransfer(transfer.id))}
          >
            <Icon name="trash" size={12} /> Clear history
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="pane-empty" style={{ minHeight: 340 }}>
          <div>
            <div className="empty-icon">
              <Icon name="activity" size={22} />
            </div>
            <div style={{ color: 'var(--text)', marginBottom: 7 }}>No transfers yet</div>
            <div style={{ color: 'var(--text-dim)', maxWidth: 380, lineHeight: 1.6 }}>
              Copy, move or drag files between panes and partitions. Progress, speed and ETA appear
              here in real time.
            </div>
          </div>
        </div>
      ) : (
        <>
          {active.map(renderTransfer)}
          {finished.map(renderTransfer)}
        </>
      )}
    </div>
  )
}
