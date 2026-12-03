import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Portable builds keep settings and the library cache beside the executable
 * so they travel with the USB drive. Installed builds use the normal per-user
 * profile. If the drive is read-only, fall back to the user profile.
 */
export function appDataDirectory(): string {
  const portableExe = process.env.PORTABLE_EXECUTABLE_FILE
  if (portableExe) {
    const portableData = join(dirname(portableExe), 'NexusDriveData')
    try {
      mkdirSync(portableData, { recursive: true })
      return portableData
    } catch {
      // Fall through to the per-user profile.
    }
  }
  return app.getPath('userData')
}