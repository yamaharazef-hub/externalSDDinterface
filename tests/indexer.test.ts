import { mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_LIBRARIES } from '@shared/categories'
import { buildLibraryIndex, searchLibrary } from '../src/main/indexer'

let root: string

beforeEach(async () => {
  root = join(tmpdir(), `nexus-index-${Date.now()}-${Math.random().toString(16).slice(2)}`)
  await mkdir(join(root, 'src'), { recursive: true })
  await mkdir(join(root, 'docs'), { recursive: true })
  await mkdir(join(root, 'node_modules', 'ignored'), { recursive: true })
  await writeFile(join(root, 'src', 'app.ts'), 'const a = 1')
  await writeFile(join(root, 'src', 'style.css'), 'body {}')
  await writeFile(join(root, 'docs', 'manual.pdf'), 'pdf')
  await writeFile(join(root, 'docs', 'notes.txt'), 'notes')
  await writeFile(join(root, 'node_modules', 'ignored', 'index.js'), 'ignored')
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('smart library indexer', () => {
  it('indexes files, skips system folders and computes stats', async () => {
    const progress: number[] = []
    const index = await buildLibraryIndex(
      root,
      'test',
      DEFAULT_LIBRARIES,
      (update) => progress.push(update.scannedFiles),
      new AbortController().signal
    )

    expect(index.fileCount).toBe(4)
    expect(index.stats.find((stat) => stat.libraryId === 'code')?.count).toBe(2)
    expect(index.stats.find((stat) => stat.libraryId === 'documents')?.count).toBe(2)
    expect(index.truncated).toBe(false)
    expect(progress.length).toBeGreaterThan(0)
  })

  it('searches by name and library filter', async () => {
    const index = await buildLibraryIndex(
      root,
      'test',
      DEFAULT_LIBRARIES,
      () => undefined,
      new AbortController().signal
    )

    const codeResults = searchLibrary(index, '', 'code')
    expect(codeResults.total).toBe(2)

    const appResults = searchLibrary(index, 'app')
    expect(appResults.items[0].name).toBe('app.ts')

    const docsResults = searchLibrary(index, 'notes', 'documents')
    expect(docsResults.total).toBe(1)
  })
})
