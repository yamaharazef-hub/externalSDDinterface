import { useMemo, useState } from 'react'
import { breadcrumbs } from '../lib/paths'
import { activePane, useNexus } from '../store'
import { Icon } from './icons'
import { FilePane } from './FilePane'
import { DetailsPanel } from './DetailsPanel'

export function Explorer(): JSX.Element {
  const state = useNexus()
  const pane = activePane(state)
  const [filter, setFilter] = useState('')

  const crumbs = useMemo(() => (pane.path ? breadcrumbs(pane.path) : []), [pane.path])
  const viewMode = state.config?.viewMode ?? 'list'

  return (
    <>
      <div className="toolbar">
        <button
          className="icon-button"
          title="Up one level (Backspace)"
          disabled={!pane.path}
          onClick={() => state.goUp(state.activePane)}
        >
          <Icon name="arrowUp" size={14} />
        </button>
        <button
          className="icon-button"
          title="Refresh (F5)"
          disabled={!pane.path}
          onClick={() => void state.refresh(state.activePane)}
        >
          <Icon name="refresh" size={13} />
        </button>

        <div className="breadcrumbs">
          {crumbs.length === 0 && <span className="crumb current">Overview</span>}
          {crumbs.map((crumb, index) => (
            <span key={crumb.path} style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
              {index > 0 && (
                <Icon name="chevronRight" size={10} className="crumb-separator" />
              )}
              <button
                className={`crumb ${index === crumbs.length - 1 ? 'current' : ''}`}
                onClick={() => void state.navigate(state.activePane, crumb.path)}
                style={{ border: 'none', background: 'none' }}
              >
                {crumb.label}
              </button>
            </span>
          ))}
        </div>

        <div className="search-box">
          <Icon name="search" size={12} />
          <input
            value={filter}
            placeholder="Filter folder…"
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setFilter('')
            }}
          />
          {filter && (
            <button
              style={{ color: 'var(--text-faint)', display: 'grid', placeItems: 'center' }}
              onClick={() => setFilter('')}
            >
              <Icon name="x" size={11} />
            </button>
          )}
        </div>

        <button
          className="icon-button"
          title="New folder"
          disabled={!pane.path}
          onClick={() => state.newFolder(state.activePane)}
        >
          <Icon name="folderPlus" size={14} />
        </button>
        <button
          className="icon-button"
          title="Copy (Ctrl+C)"
          disabled={pane.selected.length === 0}
          onClick={() => state.copySelection(false)}
        >
          <Icon name="copy" size={13} />
        </button>
        <button
          className="icon-button"
          title="Paste (Ctrl+V)"
          disabled={!state.clipboard || !pane.path}
          onClick={() => void state.paste(state.activePane)}
        >
          <Icon name="paste" size={13} />
        </button>
        <button
          className="icon-button"
          title="Move to Recycle Bin (Del)"
          disabled={pane.selected.length === 0}
          onClick={() => state.deleteSelection(state.activePane)}
        >
          <Icon name="trash" size={13} />
        </button>

        <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 2px' }} />

        <button
          className={`icon-button ${viewMode === 'list' ? 'active' : ''}`}
          title="List view"
          onClick={() => void state.updateConfig({ viewMode: 'list' })}
        >
          <Icon name="list" size={13} />
        </button>
        <button
          className={`icon-button ${viewMode === 'grid' ? 'active' : ''}`}
          title="Grid view"
          onClick={() => void state.updateConfig({ viewMode: 'grid' })}
        >
          <Icon name="grid" size={13} />
        </button>
        <button
          className={`icon-button ${state.detailsOpen ? 'active' : ''}`}
          title="Details panel"
          onClick={state.toggleDetails}
        >
          <Icon name="info" size={13} />
        </button>
      </div>

      <div className="explorer-body">
        <div className="explorer-center">
          <div className={`pane-container ${state.dualPane ? 'dual' : ''}`}>
            {state.dualPane ? (
              <>
                <FilePane paneId="left" filter={state.activePane === 'left' ? filter : ''} />
                <FilePane paneId="right" filter={state.activePane === 'right' ? filter : ''} />
              </>
            ) : (
              <FilePane key={state.activePane} paneId={state.activePane} filter={filter} />
            )}
          </div>
        </div>
        {state.detailsOpen && <DetailsPanel />}
      </div>
    </>
  )
}