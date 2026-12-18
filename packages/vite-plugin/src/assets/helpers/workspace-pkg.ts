import fs from 'node:fs'
import path from 'node:path'

const EXPORT_CONDITIONS = [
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseBarePackageSpecifier(specifier: string): { pkgName: string; subpath: string } | null {
  if (
    !specifier ||
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.startsWith('#') ||
    specifier.includes(':')
  ) {
    return null
  }
  const parts = specifier.split('/')
  if (specifier.startsWith('@')) {
    if (parts.length < 2 || parts[0]!.length <= 1 || !parts[1]) return null
    return {
      pkgName: `${parts[0]!}/${parts[1]!}`,
      subpath: parts.length > 2 ? `./${parts.slice(2).join('/')}` : '.',
    }
  }
  if (!parts[0]) return null
  return {
    pkgName: parts[0],
    subpath: parts.length > 1 ? `./${parts.slice(1).join('/')}` : '.',
  }
}

function resolveWithinPkgDir(pkgDir: string, relTarget: string): string | null {
  const candidate = path.resolve(pkgDir, relTarget)
  if (candidate !== pkgDir && !candidate.startsWith(`${pkgDir}${path.sep}`)) {
    return null
  }
  return candidate
}

function collectTargetStrings(target: unknown, out: string[]): void {
  if (typeof target === 'string') {
    if (!out.includes(target)) out.push(target)
    return
  }
  if (Array.isArray(target)) {
    for (const entry of target) collectTargetStrings(entry, out)
    return
  }
  if (isRecord(target)) {
    for (const condition of EXPORT_CONDITIONS) {
      if (Object.hasOwn(target, condition)) {
        collectTargetStrings(target[condition], out)
      }
    }
  }
}

function collectSubpathTargets(mapping: Record<string, unknown>, lookupKey: string): string[] {
  if (Object.hasOwn(mapping, lookupKey)) {
    const exact = mapping[lookupKey]
    if (exact === null) return []
    const out: string[] = []
    collectTargetStrings(exact, out)
    return out
  }

  const patterns: Array<{
    key: string
    prefixLen: number
    suffixLen: number
    captured: string
    isSlashPrefix: boolean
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
        patterns.push({
          key,
          prefixLen: prefix.length,
          suffixLen: suffix.length,
          captured: lookupKey.slice(prefix.length, lookupKey.length - suffix.length),
          isSlashPrefix: false,
        })
      }
    } else if (starIdx === -1 && key.endsWith('/') && lookupKey.startsWith(key)) {
      patterns.push({
        key,
        prefixLen: key.length,
        suffixLen: 0,
        captured: lookupKey.slice(key.length),
        isSlashPrefix: true,
      })
    }
  }

  patterns.sort((a, b) => b.prefixLen - a.prefixLen || b.suffixLen - a.suffixLen)

  const out: string[] = []
  for (const match of patterns) {
    const raw = mapping[match.key]
    if (raw === null) return out
    const rawTargets: string[] = []
    collectTargetStrings(raw, rawTargets)
    for (const rawTarget of rawTargets) {
      const resolved = match.isSlashPrefix
        ? rawTarget.endsWith('/')
          ? `${rawTarget}${match.captured}`
          : null
        : rawTarget.replace(/\*/g, match.captured)
      if (resolved && !out.includes(resolved)) out.push(resolved)
    }
  }
  return out
}

function collectExportsFieldTargets(exportsField: unknown, subpath: string): string[] {
  if (typeof exportsField === 'string' || Array.isArray(exportsField)) {
    if (subpath !== '.') return []
    const out: string[] = []
    collectTargetStrings(exportsField, out)
    return out
  }
  if (!isRecord(exportsField)) return []
  const keys = Object.keys(exportsField)
  if (keys.length === 0) return []
  const isSubpathMap = keys.some((key) => key.startsWith('.'))
  if (!isSubpathMap) {
    if (subpath !== '.') return []
    const out: string[] = []
    collectTargetStrings(exportsField, out)
    return out
  }
  return collectSubpathTargets(exportsField, subpath)
}

function resolveTargetList(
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

function readPackageJson(
  pkgDir: string,
  cache?: Map<string, Record<string, unknown> | null>,
): Record<string, unknown> | null {
  if (cache?.has(pkgDir)) return cache.get(pkgDir) ?? null
  const pkgPath = path.join(pkgDir, 'package.json')
  let parsed: Record<string, unknown> | null = null
  try {
    if (fs.statSync(pkgPath).isFile()) {
      const raw: unknown = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))
      if (isRecord(raw)) parsed = raw
    }
  } catch {
    parsed = null
  }
  cache?.set(pkgDir, parsed)
  return parsed
}

function collectCandidatePkgDirs(importer: string, root: string): string[] {
  const dirs: string[] = []
  const visited = new Set<string>()
  const startDirs = [path.dirname(path.resolve(importer)), path.resolve(root)]

  for (const startDir of startDirs) {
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
  return dirs
}

export function resolveWorkspacePackageImport(
  specifier: string,
  importer: string,
  root: string,
  resolveCandidate: (basePath: string) => string | null,
  pkgCache?: Map<string, Record<string, unknown> | null>,
): string | null {
  if (
    !specifier ||
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.includes(':')
  ) {
    return null
  }

  const candidateDirs = collectCandidatePkgDirs(importer, root)

  if (specifier.startsWith('#')) {
    for (const pkgDir of candidateDirs) {
      const pkg = readPackageJson(pkgDir, pkgCache)
      if (!pkg || !isRecord(pkg.imports)) continue
      const targets = collectSubpathTargets(pkg.imports, specifier)
      const resolved = resolveTargetList(pkgDir, targets, resolveCandidate)
      if (resolved) return resolved
    }
    return null
  }

  const parsed = parseBarePackageSpecifier(specifier)
  if (!parsed) return null

  for (const pkgDir of candidateDirs) {
    const pkg = readPackageJson(pkgDir, pkgCache)
    if (!pkg || pkg.name !== parsed.pkgName) continue
    if (!Object.hasOwn(pkg, 'exports') || pkg.exports === undefined) return null
    const targets = collectExportsFieldTargets(pkg.exports, parsed.subpath)
    return resolveTargetList(pkgDir, targets, resolveCandidate)
  }

  return null
}
