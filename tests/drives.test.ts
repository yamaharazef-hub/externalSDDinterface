import { describe, expect, it } from 'vitest'
import { isAutoOpenCandidate, listDrives } from '../src/main/drives'
import type { DriveInfo } from '../src/shared/types'

function drive(partial: Partial<DriveInfo>): DriveInfo {
  return {
    id: 'D:',
    name: 'Drive',
    root: 'D:\\',
    kind: 'fixed',
    totalBytes: 1000,
    freeBytes: 500,
    isExternal: false,
    ...partial
  }
}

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

  it('treats non-system fixed volumes as external candidates', () => {
    expect(isAutoOpenCandidate(drive({ id: 'D:', kind: 'fixed' }))).toBe(true)
    expect(isAutoOpenCandidate(drive({ id: 'C:', kind: 'fixed' }))).toBe(false)
    expect(isAutoOpenCandidate(drive({ id: 'E:', kind: 'removable' }))).toBe(true)
    expect(isAutoOpenCandidate(drive({ id: 'Z:', kind: 'network' }))).toBe(false)
    expect(isAutoOpenCandidate(drive({ id: 'D:', kind: 'fixed', isExternal: true }))).toBe(true)
  })
})
