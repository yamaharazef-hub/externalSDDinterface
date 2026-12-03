import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { formatBytes, formatDate, parentPath } from '@shared/format'
import { FALLBACK_LIBRARY } from '@shared/categories'
import type { LibraryItem, LibraryRule } from '@shared/types'
import { Icon } from './icons'
import { useNexus } from '../store'

export function LibraryView(): JSX.Element {
  const library = useNexus((state) => state.library)
  const config = useNexus((state) => state.config)
  const drives = useNexus((state) => state.drives)
  const loadLibrary = useNexus((state) => state.loadLibrary)
  const reindexLibrary = useNexus((state) => state.reindexLibrary)
  const setLibraryFilter = useNexus((state) => state.setLibraryFilter)
  const setLibraryQuery = useNexus((state) => state.setLibraryQuery)
  const setView = useNexus((state) => state.setView)
  const navigate = useNexus((state) => state.navigate)
  const activePane = useNexus((state) => state.activePane)
  const addToast = useNexus((state) => state.addToast)

  const [results, setResults] = useState<LibraryItem[]>([])
  const [searching, setSearching] = useState(false)
  const [overrideRoot, setOverrideRoot] = useState<string | null>(null)

  const currentDrive =
    drives.find((drive) => drive.root === overrideRoot) ??
    drives.find((drive) => drive.root === library.root) ??
    drives.find((drive) => drive.isExternal) ??
    drives[0]

  useEffect(() => {
    if (currentDrive && library.root !== currentDrive.root) {
      void loadLibrary(currentDrive.root, currentDrive.id)
    }
  }, [currentDrive?.root])

  useEffect(() => {
    let cancelled = false
    if (!library.root || !library.index) {
      setResults([])
      return
    }
    setSearching(true)
    const timer = setTimeout(() => {
      const search = window.nexus?.library?.search
      if (typeof search !== 'function') {
        setSearching(false)
        return
      }
      search(library.root as string, library.query, library.selectedLibrary ?? undefined, 500)
        .then((response) => {
          if (cancelled) return
          setResults(response.items)
          setSearching(false)
        })
        .catch(() => {
          if (!cancelled) setSearching(false)
        })
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [library.root, library.index, library.query, library.selectedLibrary])

  const rules: LibraryRule[] = useMemo(
    () => [...(config?.libraries ?? []), FALLBACK_LIBRARY],
    [config?.libraries]
  )

  const statFor = (id: string): { count: number; totalBytes: number } =>
    library.index?.stats.find((stat) => stat.libraryId === id) ?? { count: 0, totalBytes: 0 }

  const ruleFor = (id: string): LibraryRule =>
    rules.find((rule) => rule.id === id) ?? FALLBACK_LIBRARY

  const selectedRule = library.selectedLibrary ? ruleFor(library.selectedLibrary) : null

  return (
    <div className="library-view">
      <div className="view-header">
        <div>
          <h1 className="view-title">Smart Library</h1>
          <div className="view-subtitle">
            {currentDrive ? `${currentDrive.name} · ${currentDrive.root}` : 'No volume selected'}
            {library.index
              ? ` · ${library.index.fileCount.toLocaleString()} files · ${formatBytes(library.index.totalBytes)} · indexed ${formatDate(library.index.builtAt)}`
              : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            className="pane-drive-select"
            value={currentDrive?.root ?? ''}
            onChange={(event) => setOverrideRoot(event.target.value)}
          >
            {drives.map((drive) => (
              <option key={drive.id} value={drive.root}>
                {drive.name} ({drive.id})
              </option>
            ))}
          </select>
          {library.loading ? (
            <button
              className="btn"
              onClick={() => library.root && window.nexus.library.cancel(library.root)}
            >
              <Icon name="x" size={12} /> Cancel
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={!currentDrive}
              onClick={() => void reindexLibrary()}
            >
              <Icon name="refresh" size={12} />
              {library.index ? 'Reindex' : 'Index drive'}
            </button>
          )}
        </div>
      </div>

      {library.loading && (
        <div className="transfer-card" style={{ marginBottom: 18 }}>
          <div className="transfer-card-top">
            <div className="spinner" />
            <div style={{ flex: 1 }}>
              <div className="transfer-card-title">Indexing {library.root}</div>
              <div className="transfer-card-meta">
                {library.progress
                  ? `${library.progress.scannedFiles.toLocaleString()} files · ${library.progress.scannedDirs.toLocaleString()} folders scanned`
                  : 'Preparing…'}
              </div>
            </div>
          </div>
          <div className="progress-track">
            <div className="progress-fill animated" style={{ width: '100%' }} />
          </div>
        </div>
      )}

      {!library.index && !library.loading ? (
        <div className="pane-empty" style={{ minHeight: 340 }}>
          <div>
            <div className="empty-icon">
              <Icon name="library" size={24} />
            </div>
            <div style={{ fontSize: 15, color: 'var(--text)', marginBottom: 8 }}>
              Build your smart library
            </div>
            <div style={{ color: 'var(--text-dim)', maxWidth: 420, lineHeight: 1.6, marginBottom: 18 }}>
              NexusDrive indexes this drive locally and sorts every file into Code, Documents, Media,
              Archives and more. Nothing leaves your machine. System folders are skipped.
            </div>
            <button
              className="btn btn-primary"
              disabled={!currentDrive}
              onClick={() => void reindexLibrary()}
            >
              <Icon name="zap" size={13} /> Index {currentDrive?.name ?? 'drive'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="bento-grid">
            {rules.map((rule) => {
              const stat = statFor(rule.id)
              const active = library.selectedLibrary === rule.id
              return (
                <button
                  key={rule.id}
                  className={`bento-card ${active ? 'active' : ''}`}
                  style={{ '--card-color': rule.color } as CSSProperties}
                  onClick={() => setLibraryFilter(active ? null : rule.id)}
                >
                  <span className="bento-icon">
                    <Icon name={rule.icon} size={17} />
                  </span>
                  <span className="bento-name">{rule.name}</span>
                  <span className="bento-count">{stat.count.toLocaleString()} files</span>
                  <span className="bento-size">{formatBytes(stat.totalBytes)}</span>
                </button>
              )
            })}
          </div>

          <div className="view-header" style={{ marginBottom: 10, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="search-box" style={{ width: 300 }}>
                <Icon name="search" size={13} />
                <input
                  style={{ width: '100%' }}
                  placeholder={selectedRule ? `Search ${selectedRule.name}…` : 'Search all files…'}
                  value={library.query}
                  onChange={(event) => setLibraryQuery(event.target.value)}
                />
                {library.query && (
                  <button
                    style={{ color: 'var(--text-faint)', display: 'grid', placeItems: 'center' }}
                    onClick={() => setLibraryQuery('')}
                  >
                    <Icon name="x" size={11} />
                  </button>
                )}
              </div>
              {selectedRule && (
                <button className="btn" onClick={() => setLibraryFilter(null)}>
                  <Icon name={selectedRule.icon} size={12} style={{ color: selectedRule.color }} />
                  {selectedRule.name}
                  <Icon name="x" size={11} />
                </button>
              )}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-faint)' }}>
              {searching ? 'SEARCHING…' : `${results.length.toLocaleString()} results`}
              {library.index?.truncated ? ' · INDEX TRUNCATED AT 250K FILES' : ''}
            </div>
          </div>

          <div className="library-results">
            <div
              className="library-result-row"
              style={{
                height: 32,
                fontFamily: 'var(--font-mono)',
                fontSize: 9.5,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--text-faint)',
                borderBottom: '1px solid var(--border)'
              }}
            >
              <span>Name</span>
              <span>Location</span>
              <span>Size</span>
              <span>Modified</span>
              <span />
            </div>
            {results.map((item) => {
              const rule = ruleFor(item.libraryId)
              return (
                <div
                  key={item.path}
                  className="library-result-row"
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '40px' }}
                  onDoubleClick={() => void window.nexus.fs.open(item.path)}
                  title={item.path}
                >
                  <span className="file-name">
                    <Icon name={rule.icon} size={14} style={{ color: rule.color, flexShrink: 0 }} />
                    <span className="name-text">{item.name}</span>
                  </span>
                  <span className="library-result-path">{item.path}</span>
                  <span className="file-cell">{formatBytes(item.size)}</span>
                  <span className="file-cell">{formatDate(item.mtimeMs)}</span>
                  <span style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                    <button
                      className="icon-button"
                      style={{ width: 24, height: 24 }}
                      title="Open"
                      onClick={() => void window.nexus.fs.open(item.path)}
                    >
                      <Icon name="external" size={11} />
                    </button>
                    <button
                      className="icon-button"
                      style={{ width: 24, height: 24 }}
                      title="Reveal in Explorer"
                      onClick={() => {
                        setView('explorer')
                        const parent = parentPath(item.path)
                        if (parent) void navigate(activePane, parent)
                      }}
                    >
                      <Icon name="folder" size={11} />
                    </button>
                  </span>
                </div>
              )
            })}
            {results.length === 0 && !searching && (
              <div className="pane-empty" style={{ minHeight: 180 }}>
                <div>
                  <div className="empty-icon">
                    <Icon name="search" size={20} />
                  </div>
                  <div style={{ color: 'var(--text-dim)' }}>
                    {library.query || library.selectedLibrary
                      ? 'No files match this filter'
                      : 'No indexed files yet'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default LibraryView
