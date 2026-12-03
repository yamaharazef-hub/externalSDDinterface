import { app } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DEFAULT_LIBRARIES } from '@shared/categories'
import type { AppConfig } from '@shared/types'

export function defaultConfig(): AppConfig {
  return {
    autoOpenOnConnect: true,
    launchAtLogin: false,
    autoIndexOnConnect: true,
    gameMode: false,
    showHidden: false,
    viewMode: 'list',
    minimizeToTray: true,
    libraries: DEFAULT_LIBRARIES.map((rule) => ({ ...rule, extensions: [...rule.extensions] }))
  }
}

function sanitize(raw: unknown): AppConfig {
  const fallback = defaultConfig()
  if (!raw || typeof raw !== 'object') return fallback
  const input = raw as Partial<AppConfig>
  const config: AppConfig = {
    autoOpenOnConnect:
      typeof input.autoOpenOnConnect === 'boolean'
        ? input.autoOpenOnConnect
        : fallback.autoOpenOnConnect,
    launchAtLogin:
      typeof input.launchAtLogin === 'boolean' ? input.launchAtLogin : fallback.launchAtLogin,
    autoIndexOnConnect:
      typeof input.autoIndexOnConnect === 'boolean'
        ? input.autoIndexOnConnect
        : fallback.autoIndexOnConnect,
    gameMode: typeof input.gameMode === 'boolean' ? input.gameMode : fallback.gameMode,
    showHidden: typeof input.showHidden === 'boolean' ? input.showHidden : fallback.showHidden,
    viewMode: input.viewMode === 'grid' || input.viewMode === 'list' ? input.viewMode : 'list',
    minimizeToTray:
      typeof input.minimizeToTray === 'boolean' ? input.minimizeToTray : fallback.minimizeToTray,
    libraries: Array.isArray(input.libraries)
      ? input.libraries
          .filter(
            (rule) =>
              rule &&
              typeof rule.id === 'string' &&
              typeof rule.name === 'string' &&
              Array.isArray(rule.extensions)
          )
          .map((rule) => ({
            id: rule.id,
            name: rule.name,
            icon: typeof rule.icon === 'string' ? rule.icon : 'file',
            color: typeof rule.color === 'string' ? rule.color : '#94a3b8',
            extensions: rule.extensions
              .filter((ext): ext is string => typeof ext === 'string')
              .map((ext) => ext.toLowerCase().replace(/^\./, ''))
          }))
      : fallback.libraries
  }
  if (config.libraries.length === 0) config.libraries = fallback.libraries
  return config
}

export class ConfigStore {
  private config: AppConfig = defaultConfig()
  private readonly filePath: string
  private writing: Promise<void> = Promise.resolve()

  constructor(filePath = join(app.getPath('userData'), 'config.json')) {
    this.filePath = filePath
  }

  async load(): Promise<AppConfig> {
    try {
      if (existsSync(this.filePath)) {
        const raw = await readFile(this.filePath, 'utf-8')
        this.config = sanitize(JSON.parse(raw))
      }
    } catch {
      this.config = defaultConfig()
    }
    return this.config
  }

  get(): AppConfig {
    return this.config
  }

  async set(patch: Partial<AppConfig>): Promise<AppConfig> {
    this.config = sanitize({ ...this.config, ...patch })
    const snapshot = JSON.stringify(this.config, null, 2)
    this.writing = this.writing.then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true })
      await writeFile(this.filePath, snapshot, 'utf-8')
    })
    await this.writing
    return this.config
  }
}