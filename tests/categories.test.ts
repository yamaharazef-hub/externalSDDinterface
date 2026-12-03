import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LIBRARIES,
  FALLBACK_LIBRARY,
  extensionOf,
  isHiddenName,
  libraryForExtension
} from '@shared/categories'

describe('smart library categorization', () => {
  it('extracts lower-case extensions', () => {
    expect(extensionOf('Report.PDF')).toBe('pdf')
    expect(extensionOf('archive.tar.gz')).toBe('gz')
    expect(extensionOf('Makefile')).toBe('')
    expect(extensionOf('.gitignore')).toBe('')
    expect(extensionOf('photo.JPEG')).toBe('jpeg')
  })

  it('matches the first rule that owns an extension', () => {
    expect(libraryForExtension('tsx', DEFAULT_LIBRARIES).id).toBe('code')
    expect(libraryForExtension('pdf', DEFAULT_LIBRARIES).id).toBe('documents')
    expect(libraryForExtension('mkv', DEFAULT_LIBRARIES).id).toBe('video')
    expect(libraryForExtension('flac', DEFAULT_LIBRARIES).id).toBe('audio')
  })

  it('falls back to Other for unknown extensions', () => {
    expect(libraryForExtension('weirdext', DEFAULT_LIBRARIES).id).toBe(FALLBACK_LIBRARY.id)
    expect(libraryForExtension('', DEFAULT_LIBRARIES).id).toBe(FALLBACK_LIBRARY.id)
  })

  it('respects custom rule ordering', () => {
    const custom = [
      { id: 'mine', name: 'Mine', icon: 'file', color: '#fff', extensions: ['pdf', 'txt'] },
      ...DEFAULT_LIBRARIES
    ]
    expect(libraryForExtension('pdf', custom).id).toBe('mine')
    expect(libraryForExtension('txt', custom).id).toBe('mine')
  })

  it('detects hidden names', () => {
    expect(isHiddenName('.env')).toBe(true)
    expect(isHiddenName('file.txt')).toBe(false)
  })
})
