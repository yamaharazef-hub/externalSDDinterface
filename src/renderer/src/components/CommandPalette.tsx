import { useEffect, useMemo, useRef, useState } from 'react'
import type { LibraryItem } from '@shared/types'
import { Icon } from './icons'
import { useNexus, type ViewId } from '../store'

interface Command {
  id: string
  label: string
  icon: string
  hint?: string
  action: () => void
}

export function CommandPalette(): JSX.Element {
  const state = useNexus()
  const close = (): void => state.setPaletteOpen(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [fileResults, setFileResults] = useState<LibraryItem[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const commands = useMemo<Command[]>(() => {
    const list: Command[] = [
      {
        id: 'view-explorer',
        label: 'Go to Explorer',
        icon: 'folder',
        hint: 'View',
        action: () => state.setView('explorer')
      },
      {
        id: 'view-library',
        label: 'Go to Smart Library',
        icon: 'library',
        hint: 'View',
        action: () => state.setView('library')
      },
      {
        id: 'view-transfers',
        label: 'Go to Transfer Center',
        icon: 'activity',
        hint: 'View',
        action: () => state.setView('transfers')
      },
      {
        id: 'toggle-dual',
        label: state.dualPane ? 'Switch to single pane' : 'Switch to dual pane',
        icon: 'columns',
        hint: 'Layout',
        action: () => state.toggleDualPane()
      },
      {
        id: 'toggle-details',
        label: state.detailsOpen ? 'Hide inspector' : 'Show inspector',
        icon: 'info',
        hint: 'Layout',
        action: () => state.toggleDetails()
      },
      {
        id: 'new-folder',
        label: 'New folder in active pane',
        icon: 'folderPlus',
        hint: 'Action',
        action: () => state.newFolder(state.activePane)
      },
      {
        id: 'copy',
        label: 'Copy selection',
        icon: 'copy',
        hint: 'Ctrl+C',
        action: () => state.copySelection(false)
      },
      {
        id: 'paste',
        label: 'Paste into active pane',
        icon: 'paste',
        hint: 'Ctrl+V',
        action: () => void state.paste(state.activePane)
      },
      {
        id: 'reindex',
        label: 'Rebuild smart library index',
        icon: 'refresh',
        hint: 'Library',
        action: () => {
          state.setView('library')
          void state.reindexLibrary()
        }
      },
      {
        id: 'terminal',
        label: 'Open active folder in terminal',
        icon: 'terminal',
        hint: 'Action',
        action: () => {
          const path = state.panes[state.activePane].path
          if (path) state.openTerminal(path)
        }
      },
      {
        id: 'copy-path',
        label: 'Copy active folder path',
        icon: 'link',
        hint: 'Action',
        action: () => {
          const path = state.panes[state.activePane].path
          if (path) state.copyText(path)
        }
      },
      {
        id: 'settings',
        label: 'Open settings',
        icon: 'settings',
        hint: 'Ctrl+,',
        action: () => state.setSettingsOpen(true)
      }
    ]
    for (const drive of state.drives) {
      list.push({
        id: `drive-${drive.id}`,
        label: `Open ${drive.name}`,
        icon: drive.kind === 'removable' ? 'usb' : 'hardDrive',
        hint: drive.id,
        action: () => {
          state.setView('explorer')
          void state.navigate(state.activePane, drive.root)
        }
      })
    }
    return list
  }, [state.drives, state.dualPane, state.detailsOpen, state.activePane, state.panes])

  const commandMode = query.startsWith('>')
  const normalizedQuery = (commandMode ? query.slice(1) : query).trim().toLowerCase()

  const filteredCommands = useMemo(() => {
    if (!normalizedQuery) return commands
    const matches = commands.filter((command) =>
      command.label.toLowerCase().includes(normalizedQuery)
    )
    return matches.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(normalizedQuery) ? 0 : 1
      const bStarts = b.label.toLowerCase().startsWith(normalizedQuery) ? 0 : 1
      return aStarts - bStarts
    })
  }, [commands, normalizedQuery])

  useEffect(() => {
    let cancelled = false
    if (commandMode || normalizedQuery.length < 2 || !state.library.root || !state.library.index) {
      setFileResults([])
      return
    }
    const timer = setTimeout(() => {
      const search = window.nexus?.library?.search
      if (typeof search !== 'function') return
      search(state.library.root as string, normalizedQuery, undefined, 20)
        .then((response) => {
          if (!cancelled) setFileResults(response.items)
        })
        .catch(() => undefined)
    }, 130)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [normalizedQuery, commandMode, state.library.root, state.library.index])

  const items = useMemo(() => {
    const commandItems = filteredCommands.map((command) => ({
      kind: 'command' as const,
      id: command.id,
      label: command.label,
      icon: command.icon,
      hint: command.hint,
      action: command.action
    }))
    if (commandMode) return commandItems
    const fileItems = fileResults.map((file) => ({
      kind: 'file' as const,
      id: `file-${file.path}`,
      label: file.name,
      icon: 'file',
      hint: file.path,
      action: () => void window.nexus.fs.open(file.path)
    }))
    return [...commandItems, ...fileItems]
  }, [filteredCommands, fileResults, commandMode])

  useEffect(() => setSelectedIndex(0), [query])

  const runItem = (index: number): void => {
    const item = items[index]
    if (!item) return
    close()
    item.action()
  }

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelectedIndex((index) => Math.min(items.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelectedIndex((index) => Math.max(0, index - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      runItem(selectedIndex)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  const commandCount = filteredCommands.length

  return (
    <div className="palette-backdrop" onMouseDown={close}>
      <div className="palette" onMouseDown={(event) => event.stopPropagation()}>
        <div className="palette-input-row">
          <Icon name="command" size={16} style={{ color: 'var(--cyan)' }} />
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="Type a command or search indexed files…  (> for commands only)"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <span className="kbd">ESC</span>
        </div>
        <div className="palette-results">
          {items.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-faint)' }}>
              No matching commands or files
            </div>
          )}
          {items.map((item, index) => (
            <div key={item.id}>
              {index === 0 && !commandMode && <div className="palette-section">Commands</div>}
              {index === commandCount && !commandMode && fileResults.length > 0 && (
                <div className="palette-section">Files</div>
              )}
              <button
                className={`palette-item ${index === selectedIndex ? 'selected' : ''}`}
                onMouseEnter={() => setSelectedIndex(index)}
                onClick={() => runItem(index)}
              >
                <Icon
                  name={item.icon}
                  size={14}
                  style={{ color: item.kind === 'file' ? 'var(--violet)' : 'var(--cyan)' }}
                />
                <span
                  style={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: 360
                  }}
                >
                  {item.label}
                </span>
                {item.hint && <span className="palette-hint">{item.hint}</span>}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function viewLabel(view: ViewId): string {
  return view === 'explorer' ? 'Explorer' : view === 'library' ? 'Smart Library' : 'Transfers'
}