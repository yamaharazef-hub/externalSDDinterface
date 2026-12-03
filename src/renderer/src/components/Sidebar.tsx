import { useMemo } from 'react'
import { formatBytes, usageRatio } from '@shared/format'
import { FALLBACK_LIBRARY } from '@shared/categories'
import { Icon } from './icons'
import { useNexus, type PaneId } from '../store'

export function Sidebar(): JSX.Element {
  const drives = useNexus((state) => state.drives)
  const panes = useNexus((state) => state.panes)
  const activePane = useNexus((state) => state.activePane)
  const navigate = useNexus((state) => state.navigate)
  const setView = useNexus((state) => state.setView)
  const view = useNexus((state) => state.view)
  const config = useNexus((state) => state.config)
  const platform = useNexus((state) => state.platform)
  const refreshDrives = useNexus((state) => state.refreshDrives)
  const setSettingsOpen = useNexus((state) => state.setSettingsOpen)
  const library = useNexus((state) => state.library)
  const loadLibrary = useNexus((state) => state.loadLibrary)
  const setLibraryFilter = useNexus((state) => state.setLibraryFilter)
  const addToast = useNexus((state) => state.addToast)

  const activePath = panes[activePane].path

  const libraryRoot = useMemo(() => {
    const fromActive = drives.find((drive) =>
      activePath?.toLowerCase().startsWith(drive.root.toLowerCase())
    )
    return fromActive ?? drives.find((drive) => drive.isExternal) ?? drives[0] ?? null
  }, [drives, activePath])

  const openDrive = (root: string, event: React.MouseEvent): void => {
    const target: PaneId = event.shiftKey
      ? activePane === 'left'
        ? 'right'
        : 'left'
      : activePane
    setView('explorer')
    void navigate(target, root)
  }

  const openLibrary = (libraryId: string | null): void => {
    if (!libraryRoot) {
      addToast({
        tone: 'info',
        title: 'No drive available',
        message: 'Connect an external drive to build a smart library.'
      })
      return
    }
    setView('library')
    setLibraryFilter(libraryId)
    void loadLibrary(libraryRoot.root, libraryRoot.id)
  }

  const stats = library.index?.stats ?? []
  const statFor = (id: string): { count: number; totalBytes: number } =>
    stats.find((entry) => entry.libraryId === id) ?? { count: 0, totalBytes: 0 }

  return (
    <aside className="sidebar">
      <section className="side-section">
        <div className="side-label">
          <span>Storage</span>
          <button title="Refresh drives" onClick={() => void refreshDrives()}>
            <Icon name="refresh" size={11} />
          </button>
        </div>
        {drives.length === 0 && (
          <div className="drive-sub" style={{ padding: '4px 9px', lineHeight: 1.6 }}>
            No volumes detected.
            <br />
            Check the drive has a letter in Disk Management, then refresh.
          </div>
        )}
        {drives.map((drive) => {
          const ratio = usageRatio(drive)
          const isActive =
            view === 'explorer' &&
            activePath !== null &&
            activePath.toLowerCase().startsWith(drive.root.toLowerCase())
          return (
            <button
              key={drive.id}
              className={`drive-card ${isActive ? 'active' : ''}`}
              onClick={(event) => openDrive(drive.root, event)}
              title={`${drive.root} — click to open in active pane, Shift+click for the other pane`}
            >
              <div className="drive-card-top">
                <span className="drive-icon">
                  <Icon name={drive.kind === 'removable' ? 'usb' : 'hardDrive'} size={15} />
                </span>
                <span className="drive-meta">
                  <span className="drive-name">{drive.name}</span>
                  <span className="drive-sub">
                    {drive.id} {drive.fileSystem ? `· ${drive.fileSystem}` : ''}
                    {drive.busType ? ` · ${drive.busType}` : ''}
                  </span>
                </span>
                {drive.isExternal && <span className="drive-external-dot" title="External" />}
              </div>
              <div className="capacity-track">
                <div
                  className={`capacity-fill ${ratio > 0.9 ? 'hot' : ''}`}
                  style={{ width: `${Math.max(2, ratio * 100)}%` }}
                />
              </div>
              <div className="capacity-text">
                <span>{formatBytes(drive.freeBytes)} free</span>
                <span>{formatBytes(drive.totalBytes)}</span>
              </div>
            </button>
          )
        })}
      </section>

      <section className="side-section">
        <div className="side-label">
          <span>Smart Library</span>
          <button title="Configure libraries" onClick={() => setSettingsOpen(true)}>
            <Icon name="settings" size={11} />
          </button>
        </div>
        {config?.libraries.map((rule) => {
          const stat = statFor(rule.id)
          return (
            <button
              key={rule.id}
              className={`library-nav-item ${view === 'library' && library.selectedLibrary === rule.id ? 'active' : ''}`}
              onClick={() => openLibrary(rule.id)}
            >
              <Icon name={rule.icon} size={14} style={{ color: rule.color }} />
              <span>{rule.name}</span>
              <span className="count">{stat.count > 0 ? stat.count.toLocaleString() : '—'}</span>
            </button>
          )
        })}
        <button
          className={`library-nav-item ${view === 'library' && library.selectedLibrary === FALLBACK_LIBRARY.id ? 'active' : ''}`}
          onClick={() => openLibrary(FALLBACK_LIBRARY.id)}
        >
          <Icon name={FALLBACK_LIBRARY.icon} size={14} style={{ color: FALLBACK_LIBRARY.color }} />
          <span>{FALLBACK_LIBRARY.name}</span>
          <span className="count">
            {statFor(FALLBACK_LIBRARY.id).count > 0
              ? statFor(FALLBACK_LIBRARY.id).count.toLocaleString()
              : '—'}
          </span>
        </button>
      </section>

      <div className="sidebar-footer">
        <button className="library-nav-item" onClick={() => setSettingsOpen(true)}>
          <Icon name="settings" size={14} />
          <span>Settings</span>
        </button>
        <div className={`watcher-status ${platform?.isWindows ? '' : 'manual'}`}>
          <span className="pulse" />
          {platform?.isWindows ? 'DRIVE WATCHER ACTIVE' : 'MANUAL MODE · OS DEFAULT'}
        </div>
      </div>
    </aside>
  )
}