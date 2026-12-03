import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, mkdir, opendir, rename, rm, stat, utimes } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type {
  CopyRequest,
  FileEntry,
  FileProperties,
  ListOptions,
  TransferProgress
} from '@shared/types'
import { extensionOf, isHiddenName } from '@shared/categories'
import { pathExists } from './fsUtils'

const COPY_CONCURRENCY = 4
const STREAM_HIGH_WATER_MARK = 1024 * 1024

interface ScannedFile {
  source: string
  destination: string
  size: number
  mtimeMs: number
  mode: number
}

interface ScannedDirectory {
  source: string
  destination: string
  mode: number
}

function splitName(name: string): { stem: string; extension: string } {
  const extension = extname(name)
  return { stem: extension ? name.slice(0, -extension.length) : name, extension }
}

/**
 * Create a directory only when it is missing. Calling mkdir on an existing
 * drive root (for example D:\) can fail with EPERM on Windows even though
 * the volume is writable.
 */
async function ensureDirectory(path: string): Promise<void> {
  const info = await stat(path).catch(() => null)
  if (info) {
    if (!info.isDirectory()) throw new Error(`Not a folder: ${path}`)
    return
  }
  await mkdir(path, { recursive: true })
}

/**
 * Never overwrite: append " (copy)" / " (copy 2)" until the name is free.
 * `reserved` also covers other sources in the same batch, which are planned
 * before any bytes are written.
 */
async function reserveDestination(destination: string, reserved: Set<string>): Promise<string> {
  const isFree = async (candidate: string): Promise<boolean> =>
    !reserved.has(candidate.toLowerCase()) && !(await pathExists(candidate))

  if (await isFree(destination)) {
    reserved.add(destination.toLowerCase())
    return destination
  }
  const parent = dirname(destination)
  const { stem, extension } = splitName(basename(destination))
  for (let index = 1; index < 1000; index += 1) {
    const suffix = index === 1 ? ' (copy)' : ` (copy ${index})`
    const candidate = join(parent, `${stem}${suffix}${extension}`)
    if (await isFree(candidate)) {
      reserved.add(candidate.toLowerCase())
      return candidate
    }
  }
  const fallback = join(parent, `${stem} (copy ${Date.now()})${extension}`)
  reserved.add(fallback.toLowerCase())
  return fallback
}

async function scanSource(
  source: string,
  destinationRoot: string,
  files: ScannedFile[],
  directories: ScannedDirectory[],
  signal: AbortSignal,
  onFile?: (path: string, size: number) => void
): Promise<void> {
  signal.throwIfAborted()
  const info = await stat(source)
  if (info.isDirectory()) {
    directories.push({ source, destination: destinationRoot, mode: info.mode })
    const dir = await opendir(source)
    for await (const entry of dir) {
      signal.throwIfAborted()
      const childSource = join(source, entry.name)
      const childDestination = join(destinationRoot, entry.name)
      if (entry.isDirectory()) {
        await scanSource(childSource, childDestination, files, directories, signal, onFile)
      } else if (entry.isSymbolicLink()) {
        // Resolve the link target; fall back to copying the link itself as a file.
        try {
          const target = await stat(childSource)
          if (target.isDirectory()) {
            await scanSource(childSource, childDestination, files, directories, signal, onFile)
          } else {
            files.push({
              source: childSource,
              destination: childDestination,
              size: target.size,
              mtimeMs: target.mtimeMs,
              mode: target.mode
            })
            onFile?.(childSource, target.size)
          }
        } catch {
          // Broken link — skip silently.
        }
      } else {
        const childInfo = await stat(childSource).catch(() => null)
        if (childInfo) {
          files.push({
            source: childSource,
            destination: childDestination,
            size: childInfo.size,
            mtimeMs: childInfo.mtimeMs,
            mode: childInfo.mode
          })
          onFile?.(childSource, childInfo.size)
        }
      }
    }
  } else {
    files.push({
      source,
      destination: destinationRoot,
      size: info.size,
      mtimeMs: info.mtimeMs,
      mode: info.mode
    })
    onFile?.(source, info.size)
  }
}

export async function listDirectory(
  dirPath: string,
  options: ListOptions
): Promise<FileEntry[]> {
  const entries: FileEntry[] = []
  const dir = await opendir(dirPath)
  const names: string[] = []
  for await (const entry of dir) names.push(entry.name)

  const batchSize = 64
  for (let index = 0; index < names.length; index += batchSize) {
    const batch = names.slice(index, index + batchSize)
    const results = await Promise.all(
      batch.map(async (name): Promise<FileEntry | null> => {
        const fullPath = join(dirPath, name)
        try {
          const info = await stat(fullPath)
          return {
            name,
            path: fullPath,
            isDirectory: info.isDirectory(),
            isSymlink: info.isSymbolicLink(),
            size: info.isDirectory() ? 0 : info.size,
            mtimeMs: info.mtimeMs,
            ctimeMs: info.ctimeMs,
            ext: info.isDirectory() ? '' : extensionOf(name),
            isHidden: isHiddenName(name)
          }
        } catch {
          return null
        }
      })
    )
    for (const result of results) {
      if (!result) continue
      if (!options.showHidden && result.isHidden) continue
      entries.push(result)
    }
  }

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })
  return entries
}

export async function copyItems(
  request: CopyRequest,
  onProgress: (progress: TransferProgress) => void,
  signal: AbortSignal
): Promise<TransferProgress> {
  const progress: TransferProgress = {
    id: request.id,
    phase: 'scanning',
    sources: request.sources,
    destDir: request.destDir,
    move: Boolean(request.move),
    totalBytes: 0,
    transferredBytes: 0,
    totalFiles: 0,
    completedFiles: 0,
    currentFile: '',
    bytesPerSecond: 0,
    startedAt: Date.now()
  }

  const files: ScannedFile[] = []
  const directories: ScannedDirectory[] = []
  let lastEmit = 0
  const emit = (force = false): void => {
    const now = Date.now()
    if (!force && now - lastEmit < 100) return
    lastEmit = now
    onProgress({ ...progress })
  }

  emit(true)
  try {
    await ensureDirectory(request.destDir)
    const reserved = new Set<string>()
    let scannedBytes = 0
    for (const source of request.sources) {
      const target = await reserveDestination(join(request.destDir, basename(source)), reserved)
      await scanSource(source, target, files, directories, signal, (scannedPath, size) => {
        scannedBytes += size
        progress.currentFile = scannedPath
        progress.totalFiles = files.length
        progress.totalBytes = scannedBytes
        emit()
      })
    }

    progress.totalFiles = files.length
    progress.totalBytes = files.reduce((sum, file) => sum + file.size, 0)
    progress.phase = 'copying'
    emit(true)

    for (const directory of directories) {
      signal.throwIfAborted()
      await ensureDirectory(directory.destination)
    }

    let nextIndex = 0
    let speedBytes = 0
    let speedWindowStart = Date.now()

    const copyOne = async (file: ScannedFile): Promise<void> => {
      signal.throwIfAborted()
      progress.currentFile = file.source
      await ensureDirectory(dirname(file.destination))
      const partial = `${file.destination}.nexus-part`
      let fileBytes = 0
      const counter = new Transform({
        transform(chunk, _encoding, callback) {
          fileBytes += chunk.length
          progress.transferredBytes += chunk.length
          speedBytes += chunk.length
          callback(null, chunk)
        }
      })
      try {
        await pipeline(
          createReadStream(file.source, { highWaterMark: STREAM_HIGH_WATER_MARK }),
          counter,
          createWriteStream(partial, { flags: 'w', highWaterMark: STREAM_HIGH_WATER_MARK }),
          { signal }
        )
        await rename(partial, file.destination)
        await utimes(file.destination, new Date(), new Date(file.mtimeMs)).catch(() => undefined)
        await chmod(file.destination, file.mode).catch(() => undefined)
      } catch (error) {
        await rm(partial, { force: true }).catch(() => undefined)
        throw error
      }
      progress.completedFiles += 1

      const now = Date.now()
      const elapsed = now - speedWindowStart
      if (elapsed >= 500) {
        const instantaneous = (speedBytes / elapsed) * 1000
        progress.bytesPerSecond =
          progress.bytesPerSecond === 0
            ? instantaneous
            : progress.bytesPerSecond * 0.6 + instantaneous * 0.4
        speedBytes = 0
        speedWindowStart = now
      }
      // Keep the byte counter honest if a file was re-read.
      if (fileBytes === 0 && file.size > 0) {
        progress.transferredBytes = Math.min(progress.totalBytes, progress.transferredBytes)
      }
      emit()
    }

    const workers = Array.from({ length: Math.min(COPY_CONCURRENCY, files.length) }, async () => {
      while (nextIndex < files.length) {
        const current = files[nextIndex]
        nextIndex += 1
        await copyOne(current)
      }
    })
    await Promise.all(workers)

    if (request.move) {
      progress.phase = 'verifying'
      emit(true)
      for (let index = 0; index < request.sources.length; index += 1) {
        signal.throwIfAborted()
        await rm(request.sources[index], { recursive: true, force: true })
      }
    }

    progress.phase = 'done'
    progress.currentFile = ''
    progress.finishedAt = Date.now()
    progress.bytesPerSecond = 0
    progress.transferredBytes = progress.totalBytes
    emit(true)
    return progress
  } catch (error) {
    const aborted = signal.aborted || (error instanceof Error && error.name === 'AbortError')
    progress.phase = aborted ? 'canceled' : 'error'
    progress.error = aborted
      ? 'Transfer canceled'
      : error instanceof Error
        ? error.message
        : String(error)
    progress.finishedAt = Date.now()
    progress.bytesPerSecond = 0
    emit(true)
    if (aborted) return progress
    throw Object.assign(new Error(progress.error), { progress })
  }
}

export async function renamePath(oldPath: string, newName: string): Promise<string> {
  const parent = dirname(oldPath)
  const sanitized = newName.replace(/[\\/:*?"<>|]/g, '-').trim()
  if (!sanitized) throw new Error('Name cannot be empty')
  const target = join(parent, sanitized)
  if (target === oldPath) return target
  // Allow case-only renames on case-insensitive file systems (Windows).
  if (target.toLowerCase() === oldPath.toLowerCase()) {
    await rename(oldPath, target)
    return target
  }
  if (await pathExists(target)) throw new Error(`"${sanitized}" already exists`)
  await rename(oldPath, target)
  return target
}

export async function makeDirectory(parent: string, name: string): Promise<string> {
  const sanitized = name.replace(/[\\/:*?"<>|]/g, '-').trim()
  if (!sanitized) throw new Error('Folder name cannot be empty')
  const target = join(parent, sanitized)
  if (await pathExists(target)) throw new Error(`"${sanitized}" already exists`)
  await mkdir(target, { recursive: false })
  return target
}

export async function getProperties(path: string): Promise<FileProperties> {
  const info = await stat(path)
  return {
    path,
    name: basename(path),
    isDirectory: info.isDirectory(),
    size: info.isDirectory() ? 0 : info.size,
    mtimeMs: info.mtimeMs,
    ctimeMs: info.ctimeMs,
    birthtimeMs: info.birthtimeMs,
    mode: `0o${(info.mode & 0o777).toString(8).padStart(3, '0')}`,
    ext: info.isDirectory() ? '' : extensionOf(path)
  }
}

export { pathExists } from './fsUtils'