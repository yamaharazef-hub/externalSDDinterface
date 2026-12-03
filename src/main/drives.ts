import { execFile } from 'node:child_process'
import { readdir, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { userInfo } from 'node:os'
import { promisify } from 'node:util'
import type { DriveDiagnostics, DriveInfo } from '@shared/types'

const execFileAsync = promisify(execFile)

// PowerShell is used instead of a native dependency so the app stays a single
// clean JS bundle and works on every Windows 10/11 machine out of the box.
const WINDOWS_DRIVE_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$externalLetters = @{}
try {
  $externalDiskNumbers = @(Get-Disk -ErrorAction Stop |
    Where-Object { $_.BusType -eq 'USB' -or $_.BusType -eq 'SD' -or $_.BusType -eq 'MMC' } |
    ForEach-Object { [int]$_.Number })
  if ($externalDiskNumbers.Count -gt 0) {
    Get-Partition -ErrorAction Stop | ForEach-Object {
      if ($_.DriveLetter -and $externalDiskNumbers -contains [int]$_.DiskNumber) {
        $externalLetters[[string]$_.DriveLetter] = $true
      }
    }
  }
} catch {}

$result = @(Get-CimInstance Win32_LogicalDisk | Where-Object { $_.DeviceID } | ForEach-Object {
  $deviceId = [string]$_.DeviceID
  $driveType = [int]$_.DriveType
  $kind = 'unknown'
  if ($driveType -eq 2) { $kind = 'removable' }
  elseif ($driveType -eq 3) { $kind = 'fixed' }
  elseif ($driveType -eq 4) { $kind = 'network' }
  elseif ($driveType -eq 5) { $kind = 'cdrom' }

  $label = [string]$_.VolumeName
  if ([string]::IsNullOrWhiteSpace($label)) {
    if ($driveType -eq 4) { $label = 'Network Drive' }
    elseif ($driveType -eq 5) { $label = 'Optical Drive' }
    else { $label = 'Local Disk' }
  }

  $letter = ''
  if ($deviceId -match '^[A-Za-z]:$') { $letter = $deviceId.Substring(0, 1) }
  $isExternalDisk = $letter -ne '' -and $externalLetters.ContainsKey($letter)
  $bus = ''
  if ($isExternalDisk) { $bus = 'USB' }

  $size = 0.0
  if ($_.Size) { $size = [double]$_.Size }
  $free = 0.0
  if ($_.FreeSpace) { $free = [double]$_.FreeSpace }

  [PSCustomObject]@{
    id = $deviceId
    name = $label
    root = ($deviceId + '\')
    kind = $kind
    fileSystem = [string]$_.FileSystem
    totalBytes = $size
    freeBytes = $free
    isExternal = ($driveType -eq 2 -or $isExternalDisk)
    busType = $bus
    serial = [string]$_.VolumeSerialNumber
  }
})
if ($result.Count -eq 0) { '[]' } else { ConvertTo-Json -InputObject @($result) -Compress }
`

function parseWindowsDrives(stdout: string): DriveInfo[] {
  const trimmed = stdout.trim()
  if (!trimmed) return []
  try {
    const parsed = JSON.parse(trimmed)
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    return rows
      .filter((row) => row && typeof row.id === 'string' && row.id.length > 0)
      .map((row) => ({
        id: String(row.id),
        name: String(row.name || row.id),
        root: String(row.root || `${row.id}\\`),
        kind: (row.kind as DriveInfo['kind']) || 'unknown',
        fileSystem: row.fileSystem ? String(row.fileSystem) : undefined,
        totalBytes: Number(row.totalBytes) || 0,
        freeBytes: Number(row.freeBytes) || 0,
        isExternal: Boolean(row.isExternal),
        busType: row.busType ? String(row.busType) : undefined,
        serial: row.serial ? String(row.serial) : undefined
      }))
  } catch {
    return []
  }
}

let lastDriveError: string | null = null
let lastDriveScanAt = 0
let lastDriveCount = 0
let lastDriveSource: DriveDiagnostics['source'] = 'unknown'

export function getDriveDiagnostics(): DriveDiagnostics {
  return {
    lastError: lastDriveError,
    lastScanAt: lastDriveScanAt,
    driveCount: lastDriveCount,
    source: lastDriveSource
  }
}

/**
 * Fallback used when PowerShell is unavailable or its output cannot be parsed.
 * It probes drive letters directly with statfs so the user can still browse
 * every mounted volume even if the richer metadata query fails.
 */
async function listWindowsDrivesFallback(): Promise<DriveInfo[]> {
  const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  const results = await Promise.all(
    letters.map(async (letter): Promise<DriveInfo | null> => {
      const root = `${letter}:\\`
      try {
        const stats = await statfs(root)
        const totalBytes = Number(stats.blocks) * Number(stats.bsize)
        if (totalBytes <= 0) return null
        return {
          id: `${letter}:`,
          name: `Local Disk (${letter}:)`,
          root,
          kind: 'fixed',
          totalBytes,
          freeBytes: Number(stats.bavail) * Number(stats.bsize),
          isExternal: false
        }
      } catch {
        return null
      }
    })
  )
  return results
    .filter((drive): drive is DriveInfo => drive !== null)
    .sort((a, b) => a.id.localeCompare(b.id))
}

async function listWindowsDrives(): Promise<DriveInfo[]> {
  lastDriveScanAt = Date.now()

  // Always run the native probe. PowerShell gives richer metadata, but a
  // drive must never disappear just because CIM/Get-Disk is unavailable.
  const nativePromise = listWindowsDrivesFallback()
  let psDrives: DriveInfo[] = []
  let psError: string | null = null

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        WINDOWS_DRIVE_SCRIPT
      ],
      { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }
    )
    psDrives = parseWindowsDrives(stdout)
    if (psDrives.length === 0) psError = 'PowerShell returned no volumes'
  } catch (error) {
    psError = error instanceof Error ? error.message : String(error)
  }

  const nativeDrives = await nativePromise
  const merged = new Map<string, DriveInfo>()
  for (const drive of nativeDrives) merged.set(drive.id.toUpperCase(), drive)

  let addedByPowerShell = false
  for (const drive of psDrives) {
    const key = drive.id.toUpperCase()
    const native = merged.get(key)
    if (!native) addedByPowerShell = true
    merged.set(key, native ? { ...native, ...drive } : drive)
  }

  const drives = [...merged.values()].sort((a, b) => a.id.localeCompare(b.id))
  lastDriveCount = drives.length
  lastDriveSource =
    psDrives.length === 0 ? 'native' : addedByPowerShell || nativeDrives.length > psDrives.length ? 'merged' : 'powershell'
  lastDriveError =
    drives.length > 0 && psError
      ? `PowerShell unavailable — using native scan (${psError})`
      : psError
  return drives
}

async function describePosixMount(path: string, name: string, isExternal: boolean): Promise<DriveInfo | null> {
  try {
    const [stats, fsStats] = await Promise.all([stat(path), statfs(path)])
    if (!stats.isDirectory()) return null
    const totalBytes = Number(fsStats.blocks) * Number(fsStats.bsize)
    const freeBytes = Number(fsStats.bavail) * Number(fsStats.bsize)
    return {
      id: path,
      name,
      root: path,
      kind: 'fixed',
      fileSystem: undefined,
      totalBytes,
      freeBytes,
      isExternal,
      busType: isExternal ? 'USB' : undefined
    }
  } catch {
    return null
  }
}

async function listPosixDrives(): Promise<DriveInfo[]> {
  const drives: DriveInfo[] = []
  const seen = new Set<string>()
  const home = process.env.HOME || '/'
  const homeDrive = await describePosixMount(home, 'Home', false)
  if (homeDrive) {
    drives.push(homeDrive)
    seen.add(home)
  }

  const user = (() => {
    try {
      return userInfo().username
    } catch {
      return process.env.USER || ''
    }
  })()

  const mountRoots =
    process.platform === 'darwin'
      ? ['/Volumes']
      : [`/media/${user}`, `/run/media/${user}`, '/mnt', '/media']

  for (const mountRoot of mountRoots) {
    let entries: string[] = []
    try {
      entries = await readdir(mountRoot)
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.startsWith('.')) continue
      const fullPath = join(mountRoot, entry)
      if (seen.has(fullPath)) continue
      const info = await describePosixMount(fullPath, entry, true)
      if (info) {
        drives.push(info)
        seen.add(fullPath)
      }
    }
  }
  return drives
}

export function listDrives(): Promise<DriveInfo[]> {
  return process.platform === 'win32' ? listWindowsDrives() : listPosixDrives()
}

interface DriveWatcherEvents {
  changed: (drives: DriveInfo[]) => void
  connected: (drive: DriveInfo) => void
  disconnected: (drive: DriveInfo) => void
}

export declare interface DriveWatcher {
  on<K extends keyof DriveWatcherEvents>(event: K, listener: DriveWatcherEvents[K]): this
  emit<K extends keyof DriveWatcherEvents>(
    event: K,
    ...args: Parameters<DriveWatcherEvents[K]>
  ): boolean
}

/**
 * Polls Windows for removable/USB volumes. This is what powers
 * "plug in a drive → the interface opens". On macOS/Linux the watcher is
 * intentionally inert so the OS keeps its default mount/open behaviour.
 */
export class DriveWatcher extends EventEmitter {
  private timer: NodeJS.Timeout | null = null
  private polling = false
  private drives = new Map<string, DriveInfo>()
  private seeded = false

  constructor(private intervalMs = 2500) {
    super()
  }

  setPollInterval(intervalMs: number): void {
    if (this.intervalMs === intervalMs) return
    this.intervalMs = intervalMs
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = setInterval(() => void this.poll(), this.intervalMs)
    }
  }

  start(): void {
    if (process.platform !== 'win32' || this.timer) return
    void this.poll()
    this.timer = setInterval(() => void this.poll(), this.intervalMs)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  snapshot(): DriveInfo[] {
    return [...this.drives.values()]
  }

  private async poll(): Promise<void> {
    if (this.polling) return
    this.polling = true
    try {
      const next = await listDrives()
      // A transient PowerShell failure must not look like "every drive was
      // removed" (which would re-trigger auto-open on the next successful poll).
      if (next.length === 0) return
      const nextMap = new Map(next.map((drive) => [drive.id, drive]))
      const previous = this.drives
      this.drives = nextMap

      if (!this.seeded) {
        this.seeded = true
        this.emit('changed', next)
        return
      }

      let changed = next.length !== previous.size
      for (const drive of next) {
        const before = previous.get(drive.id)
        if (!before) {
          changed = true
          if (isAutoOpenCandidate(drive)) this.emit('connected', drive)
        } else if (
          before.isExternal !== drive.isExternal ||
          before.freeBytes !== drive.freeBytes ||
          before.totalBytes !== drive.totalBytes ||
          before.name !== drive.name
        ) {
          changed = true
        }
      }
      for (const [id, drive] of previous) {
        if (!nextMap.has(id)) {
          changed = true
          this.emit('disconnected', drive)
        }
      }
      if (changed) this.emit('changed', next)
    } finally {
      this.polling = false
    }
  }
}

export function driveKey(drive: DriveInfo): string {
  return `${drive.id}|${drive.serial ?? ''}`
}

/**
 * Auto-open candidates. Many USB HDDs/enclosures report as fixed disks and
 * some systems don't expose the USB bus, so any newly mounted non-system
 * fixed volume is treated as a likely external drive. Network and optical
 * volumes are excluded unless explicitly marked external.
 */
export function isAutoOpenCandidate(drive: DriveInfo): boolean {
  if (drive.isExternal || drive.kind === 'removable') return true
  if (drive.kind === 'network' || drive.kind === 'cdrom') return false
  return drive.kind === 'fixed' && drive.id.toUpperCase() !== 'C:'
}