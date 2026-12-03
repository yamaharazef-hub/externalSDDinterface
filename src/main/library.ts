import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { buildLibraryIndex, searchLibrary } from './indexer'
import type {
  LibraryIndex,
  LibraryProgress,
  LibraryRule,
  SearchResult
} from '@shared/types'

export class LibraryService {
  private readonly indexes = new Map<string, LibraryIndex>()
  private readonly controllers = new Map<string, AbortController>()

  constructor(
    private readonly cacheDir: string,
    private readonly getRules: () => LibraryRule[],
    private readonly emitProgress: (progress: LibraryProgress) => void
  ) {}

  private cachePath(root: string): string {
    const hash = createHash('sha1').update(root.toLowerCase()).digest('hex').slice(0, 16)
    return join(this.cacheDir, `${hash}.json`)
  }

  async index(root: string, driveId: string): Promise<LibraryIndex> {
    this.cancel(root)
    const controller = new AbortController()
    this.controllers.set(root, controller)
    try {
      const index = await buildLibraryIndex(
        root,
        driveId,
        this.getRules(),
        this.emitProgress,
        controller.signal
      )
      this.indexes.set(root, index)
      await mkdir(this.cacheDir, { recursive: true })
      await writeFile(this.cachePath(root), JSON.stringify(index), 'utf-8').catch(() => undefined)
      return index
    } finally {
      if (this.controllers.get(root) === controller) this.controllers.delete(root)
    }
  }

  cancel(root: string): void {
    const controller = this.controllers.get(root)
    if (controller) {
      controller.abort()
      this.controllers.delete(root)
    }
  }

  async getCached(root: string): Promise<LibraryIndex | null> {
    const memory = this.indexes.get(root)
    if (memory) return memory
    try {
      const raw = await readFile(this.cachePath(root), 'utf-8')
      const parsed = JSON.parse(raw) as LibraryIndex
      if (parsed.root !== root || !Array.isArray(parsed.items)) return null
      this.indexes.set(root, parsed)
      return parsed
    } catch {
      return null
    }
  }

  async search(
    root: string,
    query: string,
    libraryId?: string,
    limit = 500
  ): Promise<SearchResult> {
    const index = await this.getCached(root)
    if (!index) return { items: [], total: 0 }
    return searchLibrary(index, query, libraryId, limit)
  }

  cancelAll(): void {
    for (const root of [...this.controllers.keys()]) this.cancel(root)
  }

  clear(root: string): void {
    this.indexes.delete(root)
    this.cancel(root)
  }
}