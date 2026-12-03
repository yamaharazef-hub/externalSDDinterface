import { execFile } from 'node:child_process'
import { readdir, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { userInfo } from 'node:os'
import { promisify } from 'node:util'
import type { DriveInfo } from '@shared/types'

const execFileAsync = promisify(execFile)

// PowerShell is used instead of a native dependency so the app stays a single
// clean JS bundle and works on every Windows 10/11 machine out of the box.
const WINDOWS_DRIVE_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
$externalDisks = @{}
Get-Disk | Where-Object { $_.BusType -in @('USB', 'SD', 'MMC', 'Thunderbolt') } | ForEach-Object {
  $externalDisks[[int]$_.Number] = [string]$_.BusType
}
$result = @(Get-CimInstance Win32_LogicalDisk | Where-Object {
  $_.DriveType -eq 2 -or $_.DriveType -eq 3 -or $_.DriveType -eq 4 -or $_.DriveType -eq 5
} | ForEach-Object {
  $deviceId = [string]$_.DeviceID
  $isExternalDisk = $false
  $bus = ''
  if ($deviceId -match '^[A-Za-z]:$') {
    try {
      $driveLetter = $deviceId.Substring(0, 1)
      $partition = Get-Partition -DriveLetter $driveLetter -ErrorAction Stop
      if ($partition -and $externalDisks.ContainsKey([int]$partition.DiskNumber)) {
        $isExternalDisk = $true
        $bus = $externalDisks[[int]$partition.DiskNumber]
      }
    } catch {}
  }
  $kind = switch ([int]$_.DriveType) {
    2 { 'removable' }
    3 { 'fixed' }
    4 { 'network' }
    5 { 'cdrom' }
    default { 'unknown' }
  }
  $label = [string]$_.VolumeName
  if ([string]::IsNullOrWhiteSpace($label)) {
    $label = if ($_.DriveType -eq 4) { 'Network Drive' } elseif ($_.DriveType -eq 5) { 'Optical Drive' } else { 'Local Disk' }
  }
  [PSCustomObject]@{
    id = $deviceId
    name = $label
    root = ($deviceId + '\')
    kind = $kind
    fileSystem = [string]$_.FileSystem
    totalBytes = if ($_.Size) { [double]$_.Size } else { 0 }
    freeBytes = if ($_.FreeSpace) { [double]$_.FreeSpace } else { 0 }
    isExternal = ($_.DriveType -eq 2 -or $isExternalDisk)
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

async function listWindowsDrives(): Promise<DriveInfo[]> {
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
      { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 }
    )
    return parseWindowsDrives(stdout)
  } catch {
    return []
  }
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

  constructor(private readonly intervalMs = 2500) {
    super()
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
          if (drive.isExternal) this.emit('connected', drive)
        } else if (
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