import type { LibraryRule } from './types'

/**
 * Default smart-library rules. Users can edit these in Settings → Smart Library.
 * The order matters: the first matching rule wins.
 */
export const DEFAULT_LIBRARIES: LibraryRule[] = [
  {
    id: 'code',
    name: 'Code & Config',
    icon: 'code',
    color: '#67e8f9',
    extensions: [
      'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'py', 'rs', 'go', 'java', 'kt', 'kts',
      'c', 'h', 'cpp', 'hpp', 'cc', 'cs', 'rb', 'php', 'swift', 'scala', 'lua', 'r',
      'json', 'jsonc', 'yaml', 'yml', 'toml', 'ini', 'env', 'xml', 'html', 'htm', 'css',
      'scss', 'sass', 'less', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'dockerfile',
      'md', 'mdx', 'vue', 'svelte', 'astro', 'lock', 'gradle', 'properties'
    ]
  },
  {
    id: 'documents',
    name: 'Documents',
    icon: 'fileText',
    color: '#a78bfa',
    extensions: [
      'pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'xls', 'xlsx', 'csv', 'ppt', 'pptx',
      'odp', 'ods', 'epub', 'pages', 'numbers', 'key', 'log', 'tex', 'wps'
    ]
  },
  {
    id: 'images',
    name: 'Images',
    icon: 'image',
    color: '#f472b6',
    extensions: [
      'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'tif', 'tiff', 'heic',
      'heif', 'raw', 'cr2', 'nef', 'arw', 'dng', 'psd', 'ai', 'eps', 'avif'
    ]
  },
  {
    id: 'video',
    name: 'Video',
    icon: 'film',
    color: '#fb923c',
    extensions: [
      'mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv', 'flv', 'm4v', 'mpg', 'mpeg', '3gp', 'ts', 'm2ts'
    ]
  },
  {
    id: 'audio',
    name: 'Audio',
    icon: 'music',
    color: '#4ade80',
    extensions: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'opus', 'wma', 'aiff', 'alac', 'mid']
  },
  {
    id: 'archives',
    name: 'Archives & Images',
    icon: 'archive',
    color: '#facc15',
    extensions: [
      'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'zst', 'iso', 'img', 'dmg', 'pkg',
      'deb', 'rpm', 'apk', 'jar', 'cab'
    ]
  },
  {
    id: 'apps',
    name: 'Apps & Installers',
    icon: 'box',
    color: '#38bdf8',
    extensions: ['exe', 'msi', 'msix', 'appx', 'app', 'bin', 'run', 'com', 'scr', 'dll', 'sys']
  },
  {
    id: 'fonts',
    name: 'Fonts',
    icon: 'type',
    color: '#e879f9',
    extensions: ['ttf', 'otf', 'woff', 'woff2', 'eot']
  }
]

export const FALLBACK_LIBRARY: LibraryRule = {
  id: 'other',
  name: 'Other',
  icon: 'file',
  color: '#94a3b8',
  extensions: []
}

/** Directories that should never be indexed (OS internals / noise). */
export const DEFAULT_IGNORED_DIRS = new Set([
  'system volume information',
  '$recycle.bin',
  'recycler',
  '.spotlight-v100',
  '.trashes',
  '.fseventsd',
  '.temporaryitems',
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  '__pycache__',
  '.ds_store'
])

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  return name.slice(dot + 1).toLowerCase()
}

export function libraryForExtension(
  ext: string,
  rules: LibraryRule[]
): LibraryRule {
  const normalized = ext.toLowerCase().replace(/^\./, '')
  if (!normalized) return FALLBACK_LIBRARY
  for (const rule of rules) {
    if (rule.extensions.includes(normalized)) return rule
  }
  return FALLBACK_LIBRARY
}

export function isHiddenName(name: string): boolean {
  return name.startsWith('.')
}

export function libraryById(
  id: string,
  rules: LibraryRule[]
): LibraryRule {
  if (id === FALLBACK_LIBRARY.id) return FALLBACK_LIBRARY
  return rules.find((r) => r.id === id) ?? FALLBACK_LIBRARY
}