import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatDuration,
  formatPercent,
  joinPath,
  parentPath,
  usageRatio
} from '@shared/format'

describe('format helpers', () => {
  it('formats bytes with sensible precision', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(3.2 * 1024 * 1024 * 1024)).toBe('3.2 GB')
  })

  it('formats percentages and durations', () => {
    expect(formatPercent(0.456)).toBe('46%')
    expect(formatDuration(42)).toBe('42s')
    expect(formatDuration(125)).toBe('2m 05s')
    expect(formatDuration(3725)).toBe('1h 02m')
  })

  it('computes drive usage safely', () => {
    expect(usageRatio({ totalBytes: 100, freeBytes: 25 })).toBe(0.75)
    expect(usageRatio({ totalBytes: 0, freeBytes: 0 })).toBe(0)
    expect(usageRatio({ totalBytes: 100, freeBytes: 200 })).toBe(0)
  })
})

describe('path helpers', () => {
  it('walks Windows paths', () => {
    expect(parentPath('E:\\')).toBeNull()
    expect(parentPath('E:\\Photos')).toBe('E:\\')
    expect(parentPath('E:\\Photos\\2026')).toBe('E:\\Photos')
    expect(parentPath('E:\\Photos\\2026\\')).toBe('E:\\Photos')
  })

  it('walks POSIX paths', () => {
    expect(parentPath('/')).toBeNull()
    expect(parentPath('/media/usb')).toBe('/media')
    expect(parentPath('/media/usb/')).toBe('/media')
  })

  it('joins with the right separator', () => {
    expect(joinPath('E:\\', 'file.txt')).toBe('E:\\file.txt')
    expect(joinPath('E:\\Photos', 'file.txt')).toBe('E:\\Photos\\file.txt')
    expect(joinPath('/media/usb', 'file.txt')).toBe('/media/usb/file.txt')
  })
})
