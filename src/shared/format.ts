const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    BYTE_UNITS.length - 1
  )
  const value = bytes / Math.pow(1024, exponent)
  const fractionDigits = exponent === 0 ? 0 : value >= 100 ? 0 : decimals
  return `${value.toFixed(fractionDigits)} ${BYTE_UNITS[exponent]}`
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatPercent(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) return '0%'
  return `${(value * 100).toFixed(fractionDigits)}%`
}

export function formatDate(ms: number): string {
  if (!ms) return '—'
  const date = new Date(ms)
  const now = new Date()
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: sameYear ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export function formatIso(ms: number): string {
  if (!ms) return '—'
  return new Date(ms).toISOString().replace('T', ' ').replace('Z', ' UTC')
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—'
  const total = Math.round(seconds)
  if (total < 60) return `${total}s`
  const minutes = Math.floor(total / 60)
  const secs = total % 60
  if (minutes < 60) return `${minutes}m ${secs.toString().padStart(2, '0')}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${(minutes % 60).toString().padStart(2, '0')}m`
}

export function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0 B/s'
  return `${formatBytes(bytesPerSecond)}/s`
}

export function usageRatio(drive: { totalBytes: number; freeBytes: number }): number {
  if (!drive.totalBytes || drive.totalBytes <= 0) return 0
  const used = drive.totalBytes - drive.freeBytes
  return Math.min(1, Math.max(0, used / drive.totalBytes))
}

/** Join a path segment without doubling separators (Windows + POSIX aware). */
export function joinPath(base: string, name: string): string {
  if (!base) return name
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  return base.endsWith(separator) ? `${base}${name}` : `${base}${separator}${name}`
}

export function parentPath(path: string): string | null {
  if (!path) return null
  const normalized = path.replace(/[\\/]+$/, '')
  if (!normalized) return null
  // Windows drive root, e.g. "E:" or "E:\\"
  if (/^[a-zA-Z]:$/.test(normalized)) return null
  const index = Math.max(normalized.lastIndexOf('\\'), normalized.lastIndexOf('/'))
  if (index < 0) return null
  if (index === 2 && /^[a-zA-Z]:/.test(normalized)) return `${normalized.slice(0, 3)}` // E:\\
  const parent = normalized.slice(0, index)
  return parent || null
}

export function baseName(path: string): string {
  const normalized = path.replace(/[\\/]+$/, '')
  const index = Math.max(normalized.lastIndexOf('\\'), normalized.lastIndexOf('/'))
  return index < 0 ? normalized : normalized.slice(index + 1)
}

export function isWindowsPath(path: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith('\\\\')
}