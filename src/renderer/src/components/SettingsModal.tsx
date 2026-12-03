import { useEffect, useState } from 'react'
import { DEFAULT_LIBRARIES } from '@shared/categories'
import type { AppConfig, DriveDiagnostics, LibraryRule } from '@shared/types'
import { Icon } from './icons'
import { useNexus } from '../store'
import { UI_REVISION } from '../lib/build'

function Toggle({
  checked,
  disabled,
  onChange
}: {
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}): JSX.Element {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle-track" />
    </label>
  )
}

export function SettingsModal(): JSX.Element {
  const config = useNexus((state) => state.config)
  const platform = useNexus((state) => state.platform)
  const updateConfig = useNexus((state) => state.updateConfig)
  const setSettingsOpen = useNexus((state) => state.setSettingsOpen)
  const addToast = useNexus((state) => state.addToast)
  const refreshDrives = useNexus((state) => state.refreshDrives)
  const [diagnostics, setDiagnostics] = useState<DriveDiagnostics | null>(null)
  const [draft, setDraft] = useState<AppConfig>(
    () =>
      config ?? {
        autoOpenOnConnect: true,
        launchAtLogin: false,
        autoIndexOnConnect: true,
        gameMode: false,
        showHidden: false,
        viewMode: 'list',
        minimizeToTray: true,
        libraries: DEFAULT_LIBRARIES
      }
  )

  const close = (): void => setSettingsOpen(false)
  const isWindows = Boolean(platform?.isWindows)

  useEffect(() => {
    const read = window.nexus?.drives?.diagnostics
    if (typeof read === 'function') void read().then(setDiagnostics).catch(() => undefined)
  }, [])

  const rescan = async (): Promise<void> => {
    await refreshDrives()
    const read = window.nexus?.drives?.diagnostics
    if (typeof read === 'function') {
      setDiagnostics(await read().catch(() => null))
    }
  }

  const patch = (value: Partial<AppConfig>): void => setDraft((current) => ({ ...current, ...value }))

  const updateRule = (index: number, value: Partial<LibraryRule>): void => {
    setDraft((current) => ({
      ...current,
      libraries: current.libraries.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...value } : rule
      )
    }))
  }

  const removeRule = (index: number): void => {
    setDraft((current) => ({
      ...current,
      libraries: current.libraries.filter((_, ruleIndex) => ruleIndex !== index)
    }))
  }

  const addRule = (): void => {
    const id = `custom-${Date.now()}`
    setDraft((current) => ({
      ...current,
      libraries: [
        ...current.libraries,
        { id, name: 'New Library', icon: 'file', color: '#94a3b8', extensions: [] }
      ]
    }))
  }

  const save = async (): Promise<void> => {
    await updateConfig(draft)
    addToast({
      tone: 'success',
      title: 'Settings saved',
      message: 'Smart library rule changes apply on the next reindex.'
    })
    close()
  }

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal modal-lg" onMouseDown={(event) => event.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <h2 className="modal-title">Settings</h2>
            <div style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>
              {UI_REVISION} · local configuration stored in your user profile
            </div>
          </div>
          <button className="icon-button" style={{ marginLeft: 'auto' }} onClick={close}>
            <Icon name="x" size={15} />
          </button>
        </div>

        <section className="settings-section">
          <div className="settings-section-title">Drive automation</div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Auto-open on drive connect</div>
              <div className="setting-desc">
                {isWindows
                  ? 'Open NexusDrive when an external SSD, HDD or USB stick is connected.'
                  : 'Windows only — macOS and Linux keep the OS default mount/open behavior.'}
              </div>
            </div>
            <Toggle
              checked={draft.autoOpenOnConnect}
              disabled={!isWindows}
              onChange={(checked) => patch({ autoOpenOnConnect: checked })}
            />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Launch at sign-in</div>
              <div className="setting-desc">
                Start minimized to the system tray so drive detection is always ready.
              </div>
            </div>
            <Toggle
              checked={draft.launchAtLogin}
              disabled={!isWindows}
              onChange={(checked) => patch({ launchAtLogin: checked })}
            />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Index on connect</div>
              <div className="setting-desc">
                Build the smart library in the background when an external drive appears.
              </div>
            </div>
            <Toggle
              checked={draft.autoIndexOnConnect}
              onChange={(checked) => patch({ autoIndexOnConnect: checked })}
            />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Minimize to tray on close</div>
              <div className="setting-desc">
                Keep the drive watcher alive after the window is closed (Windows).
              </div>
            </div>
            <Toggle
              checked={draft.minimizeToTray}
              disabled={!isWindows}
              onChange={(checked) => patch({ minimizeToTray: checked })}
            />
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-title">Gaming</div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Game Mode</div>
              <div className="setting-desc">
                Pauses automatic library indexing and slows drive polling to reduce background
                disk/CPU activity. It cannot make an HDD faster — use an SSD for the best loading
                times and texture streaming.
              </div>
            </div>
            <Toggle
              checked={draft.gameMode}
              onChange={(checked) => patch({ gameMode: checked })}
            />
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-title">Explorer</div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Show hidden files</div>
              <div className="setting-desc">Include dot-files and dot-folders in listings.</div>
            </div>
            <Toggle checked={draft.showHidden} onChange={(checked) => patch({ showHidden: checked })} />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Default view</div>
              <div className="setting-desc">Choose list or grid for both panes.</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`btn ${draft.viewMode === 'list' ? 'btn-primary' : ''}`}
                onClick={() => patch({ viewMode: 'list' })}
              >
                <Icon name="list" size={12} /> List
              </button>
              <button
                className={`btn ${draft.viewMode === 'grid' ? 'btn-primary' : ''}`}
                onClick={() => patch({ viewMode: 'grid' })}
              >
                <Icon name="grid" size={12} /> Grid
              </button>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-title">Drive detection</div>
          <div className="setting-row">
            <div>
              <div className="setting-name">Drive scanner</div>
              <div className="setting-desc">
                {!isWindows
                  ? 'Not used on this platform — your OS handles mounting.'
                  : diagnostics?.lastScanAt
                    ? `${diagnostics.driveCount} volume${diagnostics.driveCount === 1 ? '' : 's'} · ${
                        diagnostics.source === 'native'
                          ? 'native scan'
                          : diagnostics.source === 'merged'
                            ? 'PowerShell + native scan'
                            : diagnostics.source === 'powershell'
                              ? 'PowerShell scan'
                              : 'scan pending'
                      } · ${new Date(diagnostics.lastScanAt).toLocaleTimeString()}${
                        diagnostics.lastError ? ` · ${diagnostics.lastError}` : ''
                      }`
                    : 'Waiting for the first scan…'}
              </div>
            </div>
            <button className="btn" onClick={() => void rescan()}>
              <Icon name="refresh" size={12} /> Rescan
            </button>
          </div>
        </section>

        <section className="settings-section">
          <div
            className="settings-section-title"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <span>Smart library rules</span>
            <span style={{ display: 'flex', gap: 6 }}>
              <button className="btn" style={{ padding: '4px 9px', fontSize: 10 }} onClick={addRule}>
                <Icon name="plus" size={10} /> Add
              </button>
              <button
                className="btn"
                style={{ padding: '4px 9px', fontSize: 10 }}
                onClick={() =>
                  patch({
                    libraries: DEFAULT_LIBRARIES.map((rule) => ({
                      ...rule,
                      extensions: [...rule.extensions]
                    }))
                  })
                }
              >
                <Icon name="refresh" size={10} /> Reset
              </button>
            </span>
          </div>
          <div style={{ color: 'var(--text-faint)', fontSize: 11, marginBottom: 12, lineHeight: 1.55 }}>
            Rules are matched by extension, top to bottom. Edit extensions as a comma-separated list
            (without dots). Reindex a drive to apply changes.
          </div>
          {draft.libraries.map((rule, index) => (
            <div className="library-rule" key={rule.id}>
              <div className="library-rule-head">
                <input
                  className="color-input"
                  type="color"
                  value={rule.color}
                  onChange={(event) => updateRule(index, { color: event.target.value })}
                  title="Accent color"
                />
                <input
                  className="text-input"
                  style={{ flex: 1 }}
                  value={rule.name}
                  onChange={(event) => updateRule(index, { name: event.target.value })}
                />
                <button
                  className="icon-button"
                  title="Remove library"
                  onClick={() => removeRule(index)}
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
              <textarea
                className="text-area"
                value={rule.extensions.join(', ')}
                placeholder="pdf, docx, txt…"
                onChange={(event) =>
                  updateRule(index, {
                    extensions: event.target.value
                      .split(/[,\s]+/)
                      .map((ext) => ext.trim().toLowerCase().replace(/^\./, ''))
                      .filter(Boolean)
                  })
                }
              />
            </div>
          ))}
        </section>

        <div className="modal-actions">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => void save()}>
            <Icon name="check" size={12} /> Save changes
          </button>
        </div>
      </div>
    </div>
  )
}
