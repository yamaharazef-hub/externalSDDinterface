import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyItems, listDirectory } from '../src/main/fileOps'
import type { TransferProgress } from '@shared/types'

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nexus-test-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('listDirectory', () => {
  it('lists folders first with metadata and honors hidden files', async () => {
    await mkdir(join(root, 'folder'))
    await writeFile(join(root, 'b.txt'), 'hello')
    await writeFile(join(root, '.secret'), 'hidden')

    const visible = await listDirectory(root, { showHidden: false })
    expect(visible.map((entry) => entry.name)).toEqual(['folder', 'b.txt'])
    expect(visible[0].isDirectory).toBe(true)
    expect(visible[1].size).toBe(5)

    const all = await listDirectory(root, { showHidden: true })
    expect(all.map((entry) => entry.name)).toContain('.secret')
  })
})

describe('copyItems', () => {
  it('copies a folder tree with progress', async () => {
    const source = join(root, 'source')
    await mkdir(join(source, 'nested'), { recursive: true })
    await writeFile(join(source, 'a.txt'), 'alpha')
    await writeFile(join(source, 'nested', 'b.bin'), Buffer.alloc(4096, 1))
    const destination = join(root, 'dest')

    const progress: TransferProgress[] = []
    const result = await copyItems(
      { id: '1', sources: [source], destDir: destination },
      (update) => progress.push(update),
      new AbortController().signal
    )

    expect(result.phase).toBe('done')
    expect(result.totalFiles).toBe(2)
    expect(result.completedFiles).toBe(2)
    expect(await readFile(join(destination, 'source', 'a.txt'), 'utf-8')).toBe('alpha')
    expect((await readdir(join(destination, 'source', 'nested'))).length).toBe(1)
    expect(progress.some((update) => update.phase === 'copying')).toBe(true)
  })

  it('never overwrites and renames collisions', async () => {
    const source = join(root, 'file.txt')
    await writeFile(source, 'v1')
    const destination = join(root, 'dest')
    await mkdir(destination)
    await writeFile(join(destination, 'file.txt'), 'existing')

    const result = await copyItems(
      { id: '2', sources: [source], destDir: destination },
      () => undefined,
      new AbortController().signal
    )

    expect(result.phase).toBe('done')
    expect(await readFile(join(destination, 'file.txt'), 'utf-8')).toBe('existing')
    expect(await readFile(join(destination, 'file (copy).txt'), 'utf-8')).toBe('v1')
  })

  it('moves files when requested', async () => {
    const source = join(root, 'move.txt')
    await writeFile(source, 'payload')
    const destination = join(root, 'dest')

    const result = await copyItems(
      { id: '3', sources: [source], destDir: destination, move: true },
      () => undefined,
      new AbortController().signal
    )

    expect(result.phase).toBe('done')
    expect(await readFile(join(destination, 'move.txt'), 'utf-8')).toBe('payload')
    await expect(readFile(source, 'utf-8')).rejects.toThrow()
  })
})
