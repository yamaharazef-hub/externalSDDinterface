import { memo, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { formatBytes, formatDate } from '@shared/format'
import type { FileEntry } from '@shared/types'
import { Icon, fileIconName } from './icons'
import { isSameOrDescendant } from '../lib/paths'
import {
  useNexus,
  type ContextMenuItem,
  type PaneId,
  type SortKey
} from '../store'
import { Welcome } from './Welcome'

const DRAG_TYPE = 'application/x-nexus-paths'

function sortEntries(
  entries: FileEntry[],
  sortBy: SortKey,
  direction: 'asc' | 'desc',
  filter: string
): FileEntry[] {
  const query = filter.trim().toLowerCase()
  const filtered = query
    ? entries.filter((entry) => entry.name.toLowerCase().includes(query))
    : entries
  const factor = direction === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    let comparison = 0
    switch (sortBy) {
      case 'size':
        comparison = a.size - b.size
        break
      case 'mtime':
        comparison = a.mtimeMs - b.mtimeMs
        break
      case 'type':
        comparison = a.ext.localeCompare(b.ext) || a.name.localeCompare(b.name)
        break
      default:
        comparison = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    }
    return comparison * factor
  })
}

function readDragPaths(event: React.DragEvent): string[] {
  const internal = event.dataTransfer.getData(DRAG_TYPE)
  if (internal) {
    try {
      const parsed = JSON.parse(internal)
      if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === 'string')
    } catch {
      // ignore malformed payload
    }
  }
  const consume = window.nexus?.fs?.consumeDroppedPaths
  return typeof consume === 'function' ? consume() : []
}

function canDrop(event: React.DragEvent): boolean {
  const types = Array.from(event.dataTransfer.types)
  return types.includes(DRAG_TYPE) || types.includes('Files')
}

export const FilePane = memo(function FilePane({
  paneId,
  filter
}: {
  paneId: PaneId
  filter: string
}): JSX.Element {
  const pane = useNexus((state) => state.panes[paneId])
  const activePane = useNexus((state) => state.activePane)
  const drives = useNexus((state) => state.drives)
  const config = useNexus((state) => state.config)
  const clipboard = useNexus((state) => state.clipboard)
  const setActivePane = useNexus((state) => state.setActivePane)
  const navigate = useNexus((state) => state.navigate)
  const refresh = useNexus((state) => state.refresh)
  const goBack = useNexus((state) => state.goBack)
  const goForward = useNexus((state) => state.goForward)
  const goUp = useNexus((state) => state.goUp)
  const select = useNexus((state) => state.select)
  const setSort = useNexus((state) => state.setSort)
  const openEntry = useNexus((state) => state.openEntry)
  const copySelection = useNexus((state) => state.copySelection)
  const copyPaths = useNexus((state) => state.copyPaths)
  const paste = useNexus((state) => state.paste)
  const deleteSelection = useNexus((state) => state.deleteSelection)
  const newFolder = useNexus((state) => state.newFolder)
  const renameEntry = useNexus((state) => state.renameEntry)
  const openContextMenu = useNexus((state) => state.openContextMenu)
  const closeContextMenu = useNexus((state) => state.closeContextMenu)
  const toggleDualPane = useNexus((state) => state.toggleDualPane)
  const toggleDetails = useNexus((state) => state.toggleDetails)
  const openTerminal = useNexus((state) => state.openTerminal)
  const revealPath = useNexus((state) => state.revealPath)
  const copyText = useNexus((state) => state.copyText)
  const addToast = useNexus((state) => state.addToast)

  const scrollRef = useRef<HTMLDivElement>(null)
  const dragDepth = useRef(0)
  const [dropActive, setDropActive] = useState(false)
  const [rowDrop, setRowDrop] = useState<string | null>(null)

  const entries = useMemo(
    () => sortEntries(pane.entries, pane.sortBy, pane.sortDir, filter),
    [pane.entries, pane.sortBy, pane.sortDir, filter]
  )

  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 34,
    overscan: 14
  })

  const isActive = activePane === paneId
  const viewMode = config?.viewMode ?? 'list'

  const handleDrop = (event: React.DragEvent, destination: string): void => {
    event.preventDefault()
    event.stopPropagation()
    dragDepth.current = 0
    setDropActive(false)
    setRowDrop(null)
    if (!destination) return
    const paths = readDragPaths(event)
    if (paths.length === 0) return
    if (paths.some((source) => isSameOrDescendant(source, destination))) {
      addToast({
        tone: 'error',
        title: 'Invalid destination',
        message: 'A folder cannot be copied into itself.'
      })
      return
    }
    void copyPaths(paths, destination, event.shiftKey)
  }

  const openMenu = (event: React.MouseEvent, entry?: FileEntry): void => {
    event.preventDefault()
    event.stopPropagation()
    setActivePane(paneId)
    if (entry && !pane.selected.includes(entry.path)) select(paneId, entry.path)
    const selection = entry
      ? pane.selected.includes(entry.path)
        ? pane.selected
        : [entry.path]
      : []

    const items: ContextMenuItem[] = []
    if (entry) {
      items.push({
        id: 'open',
        label: entry.isDirectory ? 'Open folder' : 'Open',
        icon: 'external',
        onClick: () => void openEntry(paneId, entry)
      })
      items.push({
        id: 'terminal',
        label: 'Open in Terminal',
        icon: 'terminal',
        onClick: () => openTerminal(entry.isDirectory ? entry.path : (pane.path as string))
      })
      items.push({
        id: 'copy',
        label: 'Copy',
        icon: 'copy',
        shortcut: 'Ctrl+C',
        separatorBefore: true,
        onClick: () => copySelection(false)
      })
      items.push({
        id: 'cut',
        label: 'Cut',
        icon: 'cut',
        shortcut: 'Ctrl+X',
        onClick: () => copySelection(true)
      })
    }
    items.push({
      id: 'paste',
      label: 'Paste',
      icon: 'paste',
      shortcut: 'Ctrl+V',
      disabled: !clipboard || !pane.path,
      separatorBefore: !entry,
      onClick: () => void paste(paneId)
    })
    if (entry) {
      items.push(
        {
          id: 'rename',
          label: 'Rename',
          icon: 'edit',
          shortcut: 'F2',
          disabled: selection.length !== 1,
          separatorBefore: true,
          onClick: () => selection.length === 1 && renameEntry(entry)
        },
        {
          id: 'delete',
          label: 'Move to Recycle Bin',
          icon: 'trash',
          shortcut: 'Del',
          danger: true,
          onClick: () => deleteSelection(paneId)
        },
        {
          id: 'copy-path',
          label: 'Copy path',
          icon: 'link',
          separatorBefore: true,
          onClick: () => copyText(entry.path)
        },
        {
          id: 'reveal',
          label: 'Reveal in Explorer',
          icon: 'external',
          onClick: () => revealPath(entry.path)
        },
        {
          id: 'properties',
          label: 'Properties',
          icon: 'info',
          onClick: () => toggleDetails()
        }
      )
    } else {
      items.push(
        {
          id: 'new-folder',
          label: 'New folder',
          icon: 'folderPlus',
          separatorBefore: true,
          onClick: () => newFolder(paneId)
        },
        {
          id: 'refresh',
          label: 'Refresh',
          icon: 'refresh',
          shortcut: 'F5',
          onClick: () => void refresh(paneId)
        },
        {
          id: 'terminal-here',
          label: 'Open in Terminal',
          icon: 'terminal',
          disabled: !pane.path,
          onClick: () => pane.path && openTerminal(pane.path)
        },
        {
          id: 'dual-pane',
          label: 'Toggle dual pane',
          icon: 'columns',
          onClick: () => toggleDualPane()
        }
      )
    }
    openContextMenu({ x: event.clientX, y: event.clientY, items })
  }

  const sortHeader = (key: SortKey, label: string, className = ''): JSX.Element => (
    <button className={className} onClick={() => setSort(paneId, key)}>
      {label}
      {pane.sortBy === key && <Icon name={pane.sortDir === 'asc' ? 'sortAsc' : 'sortDesc'} size={10} />}
    </button>
  )

  const renderRow = (entry: FileEntry, style?: React.CSSProperties): JSX.Element => {
    const selected = pane.selected.includes(entry.path)
    return (
      <div
        key={entry.path}
        className={`file-row ${selected ? 'selected' : ''} ${rowDrop === entry.path ? 'drop-target' : ''}`}
        style={style}
        onClick={(event) => {
          setActivePane(paneId)
          if (event.ctrlKey || event.metaKey) select(paneId, entry.path, 'toggle')
          else if (event.shiftKey) select(paneId, entry.path, 'range')
          else select(paneId, entry.path)
        }}
        onDoubleClick={() => void openEntry(paneId, entry)}
        onContextMenu={(event) => openMenu(event, entry)}
        draggable
        onDragStart={(event) => {
          const paths = pane.selected.includes(entry.path) ? pane.selected : [entry.path]
          if (!pane.selected.includes(entry.path)) select(paneId, entry.path)
          event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(paths))
          event.dataTransfer.effectAllowed = 'copyMove'
        }}
        onDragOver={(event) => {
          if (!entry.isDirectory || !canDrop(event)) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = event.shiftKey ? 'move' : 'copy'
          setRowDrop(entry.path)
        }}
        onDragLeave={() => setRowDrop((current) => (current === entry.path ? null : current))}
        onDrop={(event) => {
          if (!entry.isDirectory) return
          handleDrop(event, entry.path)
        }}
      >
        <div className="file-name">
          <Icon
            name={fileIconName(entry.ext, entry.isDirectory)}
            size={15}
            className={`file-icon ${entry.isDirectory ? 'directory' : ''}`}
          />
          <span className="name-text">{entry.name}</span>
          {entry.isSymlink && <Icon name="link" size={10} style={{ color: 'var(--text-faint)' }} />}
        </div>
        <div className="file-cell">{entry.isDirectory ? '—' : formatBytes(entry.size)}</div>
        <div className="file-cell col-mtime">{formatDate(entry.mtimeMs)}</div>
        <div className="file-cell col-type">
          <span className="type-chip">{entry.isDirectory ? 'folder' : entry.ext || 'file'}</span>
        </div>
      </div>
    )
  }

  return (
    <section
      className={`pane ${isActive ? 'active' : ''} ${dropActive ? 'drop-target' : ''}`}
      onMouseDown={() => setActivePane(paneId)}
      onDragEnter={(event) => {
        if (!pane.path || !canDrop(event)) return
        dragDepth.current += 1
        setDropActive(true)
      }}
      onDragOver={(event) => {
        if (!pane.path || !canDrop(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = event.shiftKey ? 'move' : 'copy'
      }}
      onDragLeave={() => {
        dragDepth.current -= 1
        if (dragDepth.current <= 0) {
          dragDepth.current = 0
          setDropActive(false)
        }
      }}
      onDrop={(event) => pane.path && handleDrop(event, pane.path)}
      onContextMenu={(event) => openMenu(event)}
    >
      <div className="pane-top">
        <button
          className="icon-button"
          title="Back"
          disabled={pane.historyIndex <= 0}
          onClick={() => goBack(paneId)}
        >
          <Icon name="arrowLeft" size={13} />
        </button>
        <button
          className="icon-button"
          title="Forward"
          disabled={pane.historyIndex < 0 || pane.historyIndex >= pane.history.length - 1}
          onClick={() => goForward(paneId)}
        >
          <Icon name="arrowRight" size={13} />
        </button>
        <button className="icon-button" title="Up" disabled={!pane.path} onClick={() => goUp(paneId)}>
          <Icon name="arrowUp" size={13} />
        </button>
        <span className="pane-path" title={pane.path ?? ''}>
          {pane.path ?? 'Overview'}
        </span>
        <span className="pane-tag">{paneId}</span>
        <select
          className="pane-drive-select"
          value=""
          title="Switch drive"
          onChange={(event) => {
            if (event.target.value) void navigate(paneId, event.target.value)
            event.target.value = ''
          }}
        >
          <option value="">Drives</option>
          {drives.map((drive) => (
            <option key={drive.id} value={drive.root}>
              {drive.name} ({drive.id})
            </option>
          ))}
        </select>
        <button className="icon-button" title="Refresh" onClick={() => void refresh(paneId)}>
          <Icon name="refresh" size={12} />
        </button>
      </div>

      {pane.path && viewMode === 'list' && (
        <div className="file-head">
          {sortHeader('name', 'Name')}
          {sortHeader('size', 'Size')}
          {sortHeader('mtime', 'Modified', 'col-mtime')}
          {sortHeader('type', 'Type', 'col-type')}
        </div>
      )}

      {!pane.path ? (
        <Welcome pane={paneId} />
      ) : pane.loading ? (
        <div className="pane-empty">
          <div>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>READING DIRECTORY</div>
          </div>
        </div>
      ) : pane.error ? (
        <div className="pane-empty">
          <div>
            <div className="empty-icon" style={{ color: 'var(--red)' }}>
              <Icon name="info" size={22} />
            </div>
            <div style={{ color: 'var(--text-dim)', marginBottom: 12 }}>{pane.error}</div>
            <button className="btn" onClick={() => void refresh(paneId)}>
              <Icon name="refresh" size={12} /> Retry
            </button>
          </div>
        </div>
      ) : entries.length === 0 ? (
        <div className="pane-empty">
          <div>
            <div className="empty-icon">
              <Icon name="folderOpen" size={22} />
            </div>
            <div style={{ color: 'var(--text-dim)' }}>
              {filter ? 'No matches in this folder' : 'This folder is empty'}
            </div>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="file-grid">
          {entries.slice(0, 2000).map((entry) => (
            <div
              key={entry.path}
              className={`file-tile ${pane.selected.includes(entry.path) ? 'selected' : ''}`}
              onClick={(event) => {
                setActivePane(paneId)
                if (event.ctrlKey || event.metaKey) select(paneId, entry.path, 'toggle')
                else if (event.shiftKey) select(paneId, entry.path, 'range')
                else select(paneId, entry.path)
              }}
              onDoubleClick={() => void openEntry(paneId, entry)}
              onContextMenu={(event) => openMenu(event, entry)}
              draggable
              onDragStart={(event) => {
                const paths = pane.selected.includes(entry.path) ? pane.selected : [entry.path]
                if (!pane.selected.includes(entry.path)) select(paneId, entry.path)
                event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(paths))
                event.dataTransfer.effectAllowed = 'copyMove'
              }}
              onDragOver={(event) => {
                if (!entry.isDirectory || !canDrop(event)) return
                event.preventDefault()
                event.stopPropagation()
              }}
              onDrop={(event) => entry.isDirectory && handleDrop(event, entry.path)}
            >
              <Icon
                name={fileIconName(entry.ext, entry.isDirectory)}
                size={26}
                className="tile-icon"
                style={entry.isDirectory ? { color: '#fcd34d' } : undefined}
              />
              <span className="tile-name">{entry.name}</span>
              <span className="tile-size">
                {entry.isDirectory ? 'folder' : formatBytes(entry.size)}
              </span>
            </div>
          ))}
        {entries.length > 2000 && (
            <div
              style={{
                gridColumn: '1 / -1',
                padding: '12px',
                textAlign: 'center',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'var(--text-faint)'
              }}
            >
              Showing the first 2,000 of {entries.length.toLocaleString()} items — use list view or
              the filter for large folders.
            </div>
          )}
        </div>
      ) : (
        <div ref={scrollRef} className="file-scroll">
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const entry = entries[virtualRow.index]
              return renderRow(entry, {
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: 32,
                transform: `translateY(${virtualRow.start}px)`
              })
            })}
          </div>
        </div>
      )}
      {dropActive && (
        <div
          style={{
            position: 'absolute',
            inset: 8,
            borderRadius: 12,
            border: '1.5px dashed rgba(103,232,249,.7)',
            background: 'rgba(103,232,249,.06)',
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
            zIndex: 5,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'var(--cyan)',
            letterSpacing: '0.08em'
          }}
        >
          DROP TO COPY HERE · HOLD SHIFT TO MOVE
        </div>
      )}
    </section>
  )
})

export default FilePane