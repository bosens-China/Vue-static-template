import fs from 'node:fs'
import path from 'node:path'

const EXPORT_CONDITIONS = ['import', 'node', 'default'] as const
const WORKSPACE_CONDITIONS = [
  'source',
  'browser',
  'development',
  'import',
  'module',
  'default',
  'node',
  'types',
] as const
const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const DECL_EXT_RE = /\.d\.[cm]?ts$/i
const FALLBACK_EXTENSIONS = ['.mjs', '.js', '.cjs'] as const
const FALLBACK_INDEX_FILES = ['index.mjs', 'index.js', 'index.cjs'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}

function parseBareSpecifier(specifier: string): { pkgName: string; subpath: string } | null {
  if (
    !specifier ||
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.includes(':')
  ) {
    return null
  }
  const parts = specifier.split('/')
  if (specifier.startsWith('@')) {
    if (parts.length < 2 || parts[0]!.length <= 1 || !parts[1]) {
      return null
    }
    const pkgName = `${parts[0]!}/${parts[1]!}`
    const subpath = parts.length > 2 ? `./${parts.slice(2).join('/')}` : '.'
    return { pkgName, subpath }
  }
  if (!parts[0]) return null
  const pkgName = parts[0]
  const subpath = parts.length > 1 ? `./${parts.slice(1).join('/')}` : '.'
  return { pkgName, subpath }
}

function resolveWithinPkgDir(pkgDir: string, relTarget: string): string | null {
  const candidate = path.resolve(pkgDir, relTarget)
  if (candidate !== pkgDir && !candidate.startsWith(`${pkgDir}${path.sep}`)) {
    return null
  }
  return candidate
}

function resolveExportTarget(target: unknown): string | null {
  if (typeof target === 'string') {
    return target
  }
  if (Array.isArray(target)) {
    for (const entry of target) {
      const matched = resolveExportTarget(entry)
      if (matched !== null) return matched
    }
    return null
  }
  if (isRecord(target)) {
    for (const condition of EXPORT_CONDITIONS) {
      if (Object.hasOwn(target, condition)) {
        const matched = resolveExportTarget(target[condition])
        if (matched !== null) return matched
      }
    }
  }
  return null
}

function resolveExportsField(exportsField: unknown, subpath: string): string | null {
  if (typeof exportsField === 'string' || Array.isArray(exportsField)) {
    return subpath === '.' ? resolveExportTarget(exportsField) : null
  }
  if (!isRecord(exportsField)) {
    return null
  }
  const keys = Object.keys(exportsField)
  if (keys.length === 0) {
    return null
  }
  const isSubpathMap = keys.some((key) => key.startsWith('.'))
  if (!isSubpathMap) {
    return subpath === '.' ? resolveExportTarget(exportsField) : null
  }
  if (Object.hasOwn(exportsField, subpath)) {
    return resolveExportTarget(exportsField[subpath])
  }

  const patternMatches: Array<{
    key: string
    prefixLen: number
    suffixLen: number
    match: string
  }> = []
  for (const key of keys) {
    const starIdx = key.indexOf('*')
    if (starIdx === -1 || key.indexOf('*', starIdx + 1) !== -1) continue
    const prefix = key.slice(0, starIdx)
    const suffix = key.slice(starIdx + 1)
    if (
      subpath.length >= prefix.length + suffix.length &&
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix)
    ) {
      const captured = subpath.slice(prefix.length, subpath.length - suffix.length)
      patternMatches.push({
        key,
        prefixLen: prefix.length,
        suffixLen: suffix.length,
        match: captured,
      })
    }
  }
  patternMatches.sort((a, b) => b.prefixLen - a.prefixLen || b.suffixLen - a.suffixLen)

  for (const candidate of patternMatches) {
    const rawTarget = resolveExportTarget(exportsField[candidate.key])
    if (rawTarget !== null) {
      return rawTarget.replace(/\*/g, candidate.match)
    }
  }
  return null
}

function resolveFallbackFile(pkgDir: string, relPath: string): string | null {
  const base = resolveWithinPkgDir(pkgDir, relPath)
  if (!base) return null
  if (isFile(base)) return base
  for (const ext of FALLBACK_EXTENSIONS) {
    if (isFile(`${base}${ext}`)) return `${base}${ext}`
  }
  for (const indexFile of FALLBACK_INDEX_FILES) {
    const indexPath = path.join(base, indexFile)
    if (isFile(indexPath)) return indexPath
  }
  return null
}

function resolvePackageJsonEntry(
  pkgDir: string,
  pkgJsonPath: string,
  subpath: string,
): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null

  if (Object.hasOwn(parsed, 'exports') && parsed.exports !== undefined) {
    const target = resolveExportsField(parsed.exports, subpath)
    if (!target || !target.startsWith('./')) return null
    const candidate = resolveWithinPkgDir(pkgDir, target)
    return candidate && isFile(candidate) ? candidate : null
  }

  if (subpath === '.') {
    if (typeof parsed.module === 'string') {
      const hit = resolveFallbackFile(pkgDir, parsed.module)
      if (hit) return hit
    }
    if (typeof parsed.main === 'string') {
      const hit = resolveFallbackFile(pkgDir, parsed.main)
      if (hit) return hit
    }
    for (const indexFile of FALLBACK_INDEX_FILES) {
      const candidate = path.join(pkgDir, indexFile)
      if (isFile(candidate)) return candidate
    }
    return null
  }

  return resolveFallbackFile(pkgDir, subpath)
}

export function resolveEsmBarePackage(
  specifier: string,
  importer: string,
  rootDir: string,
): string | null {
  const parsed = parseBareSpecifier(specifier)
  if (!parsed) return null

  const { pkgName, subpath } = parsed
  const visitedDirs = new Set<string>()
  const startDirs = [path.dirname(path.resolve(importer)), path.resolve(rootDir)]

  for (const startDir of startDirs) {
    let current = startDir
    while (true) {
      if (!visitedDirs.has(current)) {
        visitedDirs.add(current)
        const pkgDir = path.join(current, 'node_modules', pkgName)
        const pkgJsonPath = path.join(pkgDir, 'package.json')
        if (isFile(pkgJsonPath)) {
          const resolved = resolvePackageJsonEntry(pkgDir, pkgJsonPath, subpath)
          if (resolved) return resolved
        }
      }
      const parent = path.dirname(current)
      if (parent === current) break
      current = parent
    }
  }

  return null
}

function collectWorkspaceTargets(target: unknown, out: string[]): void {
  if (typeof target === 'string') {
    if (!out.includes(target)) out.push(target)
    return
  }
  if (Array.isArray(target)) {
    for (const entry of target) collectWorkspaceTargets(entry, out)
    return
  }
  if (isRecord(target)) {
    for (const condition of WORKSPACE_CONDITIONS) {
      if (Object.hasOwn(target, condition)) collectWorkspaceTargets(target[condition], out)
    }
  }
}

function collectSubpathTargets(mapping: Record<string, unknown>, lookupKey: string): string[] {
  if (Object.hasOwn(mapping, lookupKey)) {
    if (mapping[lookupKey] === null) return []
    const out: string[] = []
    collectWorkspaceTargets(mapping[lookupKey], out)
    return out
  }
  const matches: Array<{
    key: string
    prefixLen: number
    suffixLen: number
    captured: string
    isSlash: boolean
  }> = []
  for (const key of Object.keys(mapping)) {
    const starIdx = key.indexOf('*')
    if (starIdx !== -1 && key.indexOf('*', starIdx + 1) === -1) {
      const prefix = key.slice(0, starIdx)
      const suffix = key.slice(starIdx + 1)
      if (
        lookupKey.length >= prefix.length + suffix.length &&
        lookupKey.startsWith(prefix) &&
        lookupKey.endsWith(suffix)
      ) {
        matches.push({
          key,
          prefixLen: prefix.length,
          suffixLen: suffix.length,
          captured: lookupKey.slice(prefix.length, lookupKey.length - suffix.length),
          isSlash: false,
        })
      }
    } else if (starIdx === -1 && key.endsWith('/') && lookupKey.startsWith(key)) {
      matches.push({
        key,
        prefixLen: key.length,
        suffixLen: 0,
        captured: lookupKey.slice(key.length),
        isSlash: true,
      })
    }
  }
  matches.sort((a, b) => b.prefixLen - a.prefixLen || b.suffixLen - a.suffixLen)
  const out: string[] = []
  for (const m of matches) {
    if (mapping[m.key] === null) return out
    const rawTargets: string[] = []
    collectWorkspaceTargets(mapping[m.key], rawTargets)
    for (const rawTarget of rawTargets) {
      const resolved = m.isSlash
        ? rawTarget.endsWith('/')
          ? `${rawTarget}${m.captured}`
          : null
        : rawTarget.replace(/\*/g, m.captured)
      if (resolved && !out.includes(resolved)) out.push(resolved)
    }
  }
  return out
}

function resolveWorkspaceTargets(
  pkgDir: string,
  targets: readonly string[],
  resolveCandidate: (basePath: string) => string | null,
): string | null {
  for (const target of targets) {
    if (!target.startsWith('./') || DECL_EXT_RE.test(target)) continue
    const candidate = resolveWithinPkgDir(pkgDir, target)
    if (!candidate || NODE_MODULES_RE.test(candidate)) continue
    const resolved = resolveCandidate(candidate)
    if (resolved && !NODE_MODULES_RE.test(resolved) && !DECL_EXT_RE.test(resolved)) {
      return resolved
    }
  }
  return null
}

export function resolveWorkspaceSelfPackage(
  specifier: string,
  importer: string,
  rootDir: string,
  resolveCandidate: (basePath: string) => string | null,
): string | null {
  if (
    !specifier ||
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.includes(':')
  ) {
    return null
  }
  const visited = new Set<string>()
  const dirs: string[] = []
  for (const startDir of [path.dirname(path.resolve(importer)), path.resolve(rootDir)]) {
    let current = startDir
    while (true) {
      if (!visited.has(current)) {
        visited.add(current)
        if (!NODE_MODULES_RE.test(current)) dirs.push(current)
      }
      const parent = path.dirname(current)
      if (parent === current) break
      current = parent
    }
  }

  const parsed = specifier.startsWith('#') ? null : parseBareSpecifier(specifier)
  if (!specifier.startsWith('#') && !parsed) return null

  for (const pkgDir of dirs) {
    const pkgJsonPath = path.join(pkgDir, 'package.json')
    if (!isFile(pkgJsonPath)) continue
    let pkg: unknown
    try {
      pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))
    } catch {
      continue
    }
    if (!isRecord(pkg)) continue

    if (specifier.startsWith('#')) {
      if (!isRecord(pkg.imports)) continue
      const resolved = resolveWorkspaceTargets(
        pkgDir,
        collectSubpathTargets(pkg.imports, specifier),
        resolveCandidate,
      )
      if (resolved) return resolved
      continue
    }

    if (pkg.name !== parsed!.pkgName) continue
    if (!Object.hasOwn(pkg, 'exports') || pkg.exports === undefined) return null
    const exportsField = pkg.exports
    let targets: string[] = []
    if (typeof exportsField === 'string' || Array.isArray(exportsField)) {
      if (parsed!.subpath === '.') collectWorkspaceTargets(exportsField, targets)
    } else if (isRecord(exportsField)) {
      const keys = Object.keys(exportsField)
      if (keys.some((k) => k.startsWith('.'))) {
        targets = collectSubpathTargets(exportsField, parsed!.subpath)
      } else if (parsed!.subpath === '.') {
        collectWorkspaceTargets(exportsField, targets)
      }
    }
    return resolveWorkspaceTargets(pkgDir, targets, resolveCandidate)
  }

  return null
}
