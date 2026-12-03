import { isWindowsPath } from '@shared/format'

export interface Crumb {
  label: string
  path: string
}

export function breadcrumbs(path: string): Crumb[] {
  if (isWindowsPath(path)) {
    const normalized = path.replace(/\//g, '\\')
    if (normalized.startsWith('\\\\')) {
      const parts = normalized.split('\\').filter(Boolean)
      const crumbs: Crumb[] = []
      let current = ''
      parts.forEach((part, index) => {
        current = index === 0 ? `\\\\${part}` : `${current}\\${part}`
        crumbs.push({ label: index === 0 ? `\\\\${part}` : part, path: current })
      })
      return crumbs
    }
    const parts = normalized.split('\\').filter(Boolean)
    const crumbs: Crumb[] = []
    let current = ''
    parts.forEach((part, index) => {
      current = index === 0 ? `${part}\\` : `${current.replace(/\\$/, '')}\\${part}`
      crumbs.push({ label: part.replace(/:$/, ''), path: current })
    })
    return crumbs
  }

  const parts = path.split('/').filter(Boolean)
  const crumbs: Crumb[] = [{ label: '/', path: '/' }]
  let current = ''
  for (const part of parts) {
    current += `/${part}`
    crumbs.push({ label: part, path: current })
  }
  return crumbs
}

export function isSameOrDescendant(source: string, destination: string): boolean {
  const normalize = (value: string): string =>
    value.replace(/[\\/]+$/, '').toLowerCase()
  const src = normalize(source)
  const dest = normalize(destination)
  if (dest === src) return true
  return dest.startsWith(`${src}\\`) || dest.startsWith(`${src}/`)
}

export function nexusFileUrl(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const prefixed = normalized.startsWith('/') ? normalized : `/${normalized}`
  const encoded = prefixed
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `nexus-file://${encoded}`
}