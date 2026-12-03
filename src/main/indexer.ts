import { opendir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import {
  DEFAULT_IGNORED_DIRS,
  FALLBACK_LIBRARY,
  extensionOf,
  libraryForExtension
} from '@shared/categories'
import type {
  LibraryIndex,
  LibraryItem,
  LibraryProgress,
  LibraryRule,
  LibraryStats,
  SearchResult
} from '@shared/types'

export const MAX_INDEXED_FILES = 250_000

export async function buildLibraryIndex(
  root: string,
  driveId: string,
  rules: LibraryRule[],
  onProgress: (progress: LibraryProgress) => void,
  signal: AbortSignal
): Promise<LibraryIndex> {
  const startedAt = Date.now()
  const items: LibraryItem[] = []
  const statsMap = new Map<string, LibraryStats>()
  const queue: string[] = [root]
  let queueIndex = 0
  let scannedDirs = 0
  let truncated = false
  let lastEmit = 0

  const emit = (done: boolean, force = false): void => {
    const now = Date.now()
    if (!force && now - lastEmit < 150) return
    lastEmit = now
    onProgress({ root, scannedFiles: items.length, scannedDirs, done })
  }

  const bumpStat = (libraryId: string, size: number): void => {
    const current = statsMap.get(libraryId) ?? { libraryId, count: 0, totalBytes: 0 }
    current.count += 1
    current.totalBytes += size
    statsMap.set(libraryId, current)
  }

  while (queueIndex < queue.length) {
    signal.throwIfAborted()
    const currentDir = queue[queueIndex]
    queueIndex += 1
    let dir
    try {
      dir = await opendir(currentDir)
    } catch {
      continue
    }
    scannedDirs += 1
    try {
      for await (const entry of dir) {
        if (signal.aborted) throw new Error('IndexCanceled')
        const fullPath = join(currentDir, entry.name)
        if (entry.isDirectory()) {
          if (DEFAULT_IGNORED_DIRS.has(entry.name.toLowerCase())) continue
          queue.push(fullPath)
          continue
        }
        if (!entry.isFile() && !entry.isSymbolicLink()) continue
        if (entry.name.toLowerCase() === '.ds_store') continue
        if (items.length >= MAX_INDEXED_FILES) {
          truncated = true
          queue.length = 0
          break
        }
        let size = 0
        let mtimeMs = 0
        try {
          const info = await stat(fullPath)
          size = info.size
          mtimeMs = info.mtimeMs
        } catch {
          continue
        }
        const ext = extensionOf(entry.name)
        const rule = libraryForExtension(ext, rules)
        const libraryId = rule.id || FALLBACK_LIBRARY.id
        items.push({
          path: fullPath,
          name: entry.name,
          ext,
          size,
          mtimeMs,
          libraryId
        })
        bumpStat(libraryId, size)
        if (items.length % 200 === 0) emit(false)
      }
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.message === 'IndexCanceled')) {
        throw new Error('IndexCanceled')
      }
      // Unreadable directory (permissions, disconnected drive) — skip it.
    }
    emit(false)
  }

  items.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const stats = [...statsMap.values()].sort((a, b) => b.totalBytes - a.totalBytes)
  const result: LibraryIndex = {
    root,
    driveId,
    builtAt: Date.now(),
    durationMs: Date.now() - startedAt,
    fileCount: items.length,
    totalBytes: items.reduce((sum, item) => sum + item.size, 0),
    truncated,
    stats,
    items
  }
  emit(true, true)
  return result
}

export function searchLibrary(
  index: LibraryIndex,
  query: string,
  libraryId?: string,
  limit = 500
): SearchResult {
  const normalized = query.trim().toLowerCase()
  const matches: LibraryItem[] = []
  for (const item of index.items) {
    if (libraryId && item.libraryId !== libraryId) continue
    if (!normalized) {
      matches.push(item)
    } else {
      const name = item.name.toLowerCase()
      const path = item.path.toLowerCase()
      if (name.includes(normalized) || path.includes(normalized)) matches.push(item)
    }
    if (matches.length >= limit) break
  }
  // Prefix matches first, then shorter paths — feels like an IDE quick-open.
  if (normalized) {
    matches.sort((a, b) => {
      const aPrefix = a.name.toLowerCase().startsWith(normalized) ? 0 : 1
      const bPrefix = b.name.toLowerCase().startsWith(normalized) ? 0 : 1
      if (aPrefix !== bPrefix) return aPrefix - bPrefix
      return a.path.length - b.path.length
    })
  }
  return { items: matches, total: matches.length }
}

export function libraryStatsFor(index: LibraryIndex): LibraryStats[] {
  return index.stats
}

export function itemName(path: string): string {
  return basename(path)
}