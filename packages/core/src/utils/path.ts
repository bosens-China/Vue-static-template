function normalizeSlashes(input: string): string {
  return input.replace(/\\/g, '/')
}

function stripTrailingSlashes(input: string): string {
  if (input === '/') return '/'
  let end = input.length
  while (end > 1 && input.charCodeAt(end - 1) === 47) {
    end--
  }
  return input.slice(0, end)
}

export function posixDirname(filePath: string): string {
  const normalized = stripTrailingSlashes(normalizeSlashes(filePath))
  if (!normalized || normalized === '/') return normalized || '.'
  const lastSlash = normalized.lastIndexOf('/')
  if (lastSlash === -1) return '.'
  if (lastSlash === 0) return '/'
  return stripTrailingSlashes(normalized.slice(0, lastSlash))
}

export function posixBasename(filePath: string, ext?: string): string {
  const normalized = stripTrailingSlashes(normalizeSlashes(filePath))
  if (!normalized || normalized === '/') return ''
  const lastSlash = normalized.lastIndexOf('/')
  const base = lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1)
  if (ext && base.endsWith(ext) && base.length > ext.length) {
    return base.slice(0, base.length - ext.length)
  }
  return base
}

export function posixExtname(filePath: string): string {
  const base = posixBasename(filePath)
  const dot = base.lastIndexOf('.')
  if (dot <= 0) return ''
  return base.slice(dot)
}

function splitNormalizedSegments(dirPath: string): string[] {
  const normalized = normalizeSlashes(dirPath)
  const out: string[] = []
  for (const part of normalized.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') {
        out.pop()
      } else {
        out.push('..')
      }
    } else {
      out.push(part)
    }
  }
  return out
}

export function posixRelative(fromDir: string, toDir: string): string {
  const fromParts = splitNormalizedSegments(fromDir)
  const toParts = splitNormalizedSegments(toDir)
  let common = 0
  const maxCommon = Math.min(fromParts.length, toParts.length)
  while (common < maxCommon && fromParts[common] === toParts[common]) {
    common++
  }
  const ups: string[] = []
  for (let i = common; i < fromParts.length; i++) {
    ups.push('..')
  }
  return [...ups, ...toParts.slice(common)].join('/')
}
