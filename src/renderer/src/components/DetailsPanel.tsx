import { useEffect, useState } from 'react'
import { formatBytes, formatIso } from '@shared/format'
import type { FileProperties } from '@shared/types'
import { nexusFileUrl } from '../lib/paths'
import { activePane, selectedEntries, useNexus } from '../store'
import { Icon, fileIconName } from './icons'

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'ico',
  'avif'
])

export function DetailsPanel(): JSX.Element {
  const state = useNexus()
  const pane = activePane(state)
  const selected = selectedEntries(pane)
  const [properties, setProperties] = useState<FileProperties | null>(null)

  const single = selected.length === 1 ? selected[0] : null

  useEffect(() => {
    let cancelled = false
    if (!single) {
      setProperties(null)
      return
    }
    const readProperties = window.nexus?.fs?.properties
    if (typeof readProperties !== 'function') {
      setProperties(null)
      return
    }
    readProperties(single.path)
      .then((result) => {
        if (!cancelled) setProperties(result)
      })
      .catch(() => {
        if (!cancelled) setProperties(null)
      })
    return () => {
      cancelled = true
    }
  }, [single?.path])

  const totalBytes = selected.reduce((sum, entry) => sum + entry.size, 0)

  return (
    <aside className="details-panel">
      <div className="side-label" style={{ marginBottom: 12 }}>
        <span>Inspector</span>
        <Icon name="cpu" size={11} />
      </div>
      {!single ? (
        <>
          <div className="details-name">
            {selected.length > 1 ? `${selected.length} items selected` : 'Nothing selected'}
          </div>
          <div className="details-path">
            {selected.length > 1
              ? `${formatBytes(totalBytes)} across ${selected.length} items`
              : pane.path
                ? `${pane.entries.length.toLocaleString()} items in this folder`
                : 'Select a file to inspect its metadata.'}
          </div>
          {selected.length > 1 && (
            <div className="details-actions">
              <button className="btn" onClick={() => state.copySelection(false)}>
                <Icon name="copy" size={12} /> Copy selection
              </button>
              <button className="btn btn-danger" onClick={() => state.deleteSelection(state.activePane)}>
                <Icon name="trash" size={12} /> Move to Recycle Bin
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {IMAGE_EXTENSIONS.has(single.ext) && single.size < 30 * 1024 * 1024 && (
            <img className="details-preview" src={nexusFileUrl(single.path)} alt={single.name} />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 6 }}>
            <Icon
              name={fileIconName(single.ext, single.isDirectory)}
              size={18}
              style={{ color: single.isDirectory ? '#fcd34d' : 'var(--cyan)' }}
            />
            <div className="details-name">{single.name}</div>
          </div>
          <div className="details-path">{single.path}</div>
          <dl className="details-grid">
            <dt>Kind</dt>
            <dd>{single.isDirectory ? 'Folder' : single.ext ? `.${single.ext}` : 'File'}</dd>
            <dt>Size</dt>
            <dd>{single.isDirectory ? '—' : formatBytes(single.size)}</dd>
            <dt>Modified</dt>
            <dd>{formatIso(single.mtimeMs)}</dd>
            {properties && (
              <>
                <dt>Created</dt>
                <dd>{formatIso(properties.birthtimeMs)}</dd>
                <dt>Mode</dt>
                <dd>{properties.mode}</dd>
              </>
            )}
          </dl>
          <div className="details-actions">
            <button className="btn btn-primary" onClick={() => void state.openEntry(state.activePane, single)}>
              <Icon name="external" size={12} /> Open
            </button>
            <button className="btn" onClick={() => state.revealPath(single.path)}>
              <Icon name="folder" size={12} /> Reveal
            </button>
            <button
              className="btn"
              onClick={() => state.openTerminal(single.isDirectory ? single.path : (pane.path as string))}
            >
              <Icon name="terminal" size={12} /> Terminal here
            </button>
            <button className="btn" onClick={() => state.copyText(single.path)}>
              <Icon name="link" size={12} /> Copy path
            </button>
          </div>
        </>
      )}
    </aside>
  )
}