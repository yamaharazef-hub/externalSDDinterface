import { describe, expect, it } from 'vitest'
import { listDrives } from '../src/main/drives'

describe('drive discovery', () => {
  it('returns an array of volumes with sane metadata', async () => {
    const drives = await listDrives()
    expect(Array.isArray(drives)).toBe(true)
    for (const drive of drives) {
      expect(typeof drive.id).toBe('string')
      expect(typeof drive.root).toBe('string')
      expect(drive.totalBytes).toBeGreaterThanOrEqual(0)
      expect(drive.freeBytes).toBeGreaterThanOrEqual(0)
    }
    if (process.platform !== 'win32') {
      expect(drives.length).toBeGreaterThan(0)
      expect(drives.some((drive) => drive.name === 'Home')).toBe(true)
    }
  })
})
