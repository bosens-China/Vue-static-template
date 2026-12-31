import fs from 'node:fs'
import path from 'node:path'
import { generateVirtualTsForSfc, type StaticDataResolver } from '@vue-static-template/core'
import type { Alias } from 'vite'
import { canonicalizeFsPath } from '../path-utils.js'
import { createStaticDataResolver } from '../resolver.js'
import {
  collectRouteTypePatterns,
  generateInferredRoutesDtsContent,
} from '../routing/routes-dts.js'
import type { ContentExtension } from '../types.js'
import {
  CONTENT_MAPPER_INTERNAL_ERROR_CODE,
  type CloseProjectParams,
  type ContentMapperDiagnostic,
  type MappedOutput,
  type OpenProjectParams,
  type OpenProjectResult,
  type PositionEncoding,
  type TransformParams,
  type TransformResult,
} from './protocol.js'
import { encodeContentMapperSpans } from './spans.js'

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const FRAMEWORK_PACKAGES = [
  'vite-plugin-vue-static',
  '@vue-static-template/node',
  '@vue-static-template/core',
] as const
const DEFAULT_FRAMEWORK_TYPES_PACKAGE = '@vue-static-template/core/reactivity'
const SUPPLEMENTAL_ROUTES_BATCH_TTL_MS = 250
const FALLBACK_VIRTUAL_TS =
  'declare const __vstFallback: (props: Record<string, unknown>) => unknown\nexport default __vstFallback\n'

interface CachedFrameworkPkg {
  resolved: string
  pkgJsonPath: string
}

export interface SupplementalRoutesCache {
  snapshotKey: string
  dts: string | null
  checkedAt: number
  canonicalPagesRoot: string
  knownPages: Set<string>
  seenInBatch: Set<string>
}

export interface ContentMapperProjectManagerDeps {
  generateVirtualTs?: typeof generateVirtualTsForSfc
}

export interface ContentMapperProjectState {
  projectHandle: string
  configFileName: string
  rootDir: string
  canonicalRootDir: string
  frameworkTypesPackage: string
  resolver: StaticDataResolver
  pagesDirOption: string
  inMemoryExtensions: readonly ContentExtension[]
  locales?: readonly string[]
  supplementalRoutesCache?: SupplementalRoutesCache
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPathInsideDir(filePath: string, dirPath: string): boolean {
  const rel = path.relative(dirPath, filePath)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function resolveFrameworkTypesPackageForDir(
  startDir: string,
  cache: Map<string, CachedFrameworkPkg>,
): string | null {
  const visited: string[] = []
  let current = path.resolve(startDir)
  while (true) {
    const hit = cache.get(current)
    if (hit) {
      if (fs.existsSync(hit.pkgJsonPath)) {
        for (const dir of visited) cache.set(dir, hit)
        return hit.resolved
      }
      cache.delete(current)
    }
    visited.push(current)
    for (const pkgName of FRAMEWORK_PACKAGES) {
      const candidate = path.join(current, 'node_modules', ...pkgName.split('/'), 'package.json')
      if (fs.existsSync(candidate)) {
        const entry: CachedFrameworkPkg = {
          resolved: `${pkgName}/reactivity`,
          pkgJsonPath: candidate,
        }
        for (const dir of visited) cache.set(dir, entry)
        return entry.resolved
      }
    }
    const parent = path.dirname(current)
    if (parent === current) {
      return null
    }
    current = parent
  }
}

function extractTsconfigPathAliases(rootDir: string, compilerOptions: unknown): Alias[] {
  if (!isRecord(compilerOptions) || !isRecord(compilerOptions.paths)) return []
  const baseUrl =
    typeof compilerOptions.baseUrl === 'string' && compilerOptions.baseUrl.length > 0
      ? path.resolve(rootDir, compilerOptions.baseUrl)
      : typeof compilerOptions.pathsBasePath === 'string' &&
          compilerOptions.pathsBasePath.length > 0
        ? path.resolve(rootDir, compilerOptions.pathsBasePath)
        : rootDir

  const aliases: Alias[] = []
  for (const [pattern, rawTargets] of Object.entries(compilerOptions.paths)) {
    if (!Array.isArray(rawTargets)) continue
    for (const target of rawTargets) {
      if (typeof target !== 'string') continue
      if (pattern.endsWith('/*') && (target.endsWith('/*') || target === '*')) {
        const findPrefix = pattern.slice(0, -1)
        const targetDir = target === '*' ? baseUrl : path.resolve(baseUrl, target.slice(0, -2))
        aliases.push({ find: findPrefix, replacement: `${targetDir}${path.sep}` })
      } else if (!pattern.includes('*') && !target.includes('*')) {
        aliases.push({ find: pattern, replacement: path.resolve(baseUrl, target) })
      }
    }
  }
  return aliases
}

function resolveLocalesOption(options: unknown): readonly string[] | undefined {
  if (!isRecord(options) || !Array.isArray(options.locales)) return undefined
  const out = options.locales.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0,
  )
  return out.length > 0 ? out : undefined
}

function resolvePagesDirOption(options: unknown): string {
  if (isRecord(options) && typeof options.pagesDir === 'string' && options.pagesDir.trim()) {
    return options.pagesDir.trim()
  }
  return 'src/pages'
}

function resolveInMemoryExtensions(options: unknown): readonly ContentExtension[] {
  const extensions = new Set<string>(['.md'])
  if (isRecord(options) && Array.isArray(options.extensions)) {
    for (const item of options.extensions) {
      if (typeof item === 'string' && item.trim().length > 0) {
        const trimmed = item.trim()
        extensions.add(trimmed.startsWith('.') ? trimmed : `.${trimmed}`)
      }
    }
  }
  return [
    {
      name: 'content-mapper-in-memory-routes',
      extensions: [...extensions],
      transformPage: () => ({ html: '' }),
    },
  ]
}

function computePagesDirSnapshot(
  pagesRoot: string,
): { snapshotKey: string; knownPages: Set<string> } | null {
  let rootStat: fs.Stats
  try {
    rootStat = fs.statSync(pagesRoot)
  } catch {
    return null
  }
  if (!rootStat.isDirectory()) return null
  const parts: string[] = []
  const knownPages = new Set<string>()
  const walk = (dir: string, rel: string, stat: fs.Stats): void => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
    const names: string[] = []
    const subdirs: Array<{ full: string; rel: string }> = []
    for (const entry of entries) {
      names.push(entry.name)
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        subdirs.push({
          full: fullPath,
          rel: rel ? `${rel}/${entry.name}` : entry.name,
        })
      } else {
        knownPages.add(fullPath)
      }
    }
    parts.push(`${rel}:${stat.mtimeMs}:${names.join(',')}`)
    for (const sub of subdirs) {
      try {
        const subStat = fs.statSync(sub.full)
        if (subStat.isDirectory()) walk(sub.full, sub.rel, subStat)
      } catch {
        // Directory removed concurrently during scan
      }
    }
  }
  try {
    walk(pagesRoot, '', rootStat)
  } catch {
    return null
  }
  return { snapshotKey: parts.join('\n'), knownPages }
}

function resolveSupplementalRoutesDts(
  project: ContentMapperProjectState,
  canonicalFilePath: string,
): string | null {
  if (project.configFileName.length === 0) return null
  const routesDtsPath = path.join(project.rootDir, '.vue-static', 'routes.d.ts')
  if (fs.existsSync(routesDtsPath)) {
    project.supplementalRoutesCache = undefined
    return null
  }
  const now = Date.now()
  const cached = project.supplementalRoutesCache
  if (cached && now - cached.checkedAt < SUPPLEMENTAL_ROUTES_BATCH_TTL_MS) {
    const isUnseenPage =
      isPathInsideDir(canonicalFilePath, cached.canonicalPagesRoot) &&
      !cached.knownPages.has(canonicalFilePath)
    if (!isUnseenPage && !cached.seenInBatch.has(canonicalFilePath)) {
      cached.seenInBatch.add(canonicalFilePath)
      return cached.dts
    }
  }
  const pagesRoot = path.isAbsolute(project.pagesDirOption)
    ? project.pagesDirOption
    : path.resolve(project.rootDir, project.pagesDirOption)
  const canonicalPagesRoot = canonicalizeFsPath(pagesRoot)
  const snapshot = computePagesDirSnapshot(canonicalPagesRoot)
  if (snapshot === null) {
    project.supplementalRoutesCache = undefined
    return null
  }
  if (cached && cached.snapshotKey === snapshot.snapshotKey) {
    cached.checkedAt = now
    cached.canonicalPagesRoot = canonicalPagesRoot
    cached.knownPages = snapshot.knownPages
    cached.seenInBatch = new Set([canonicalFilePath])
    return cached.dts
  }
  try {
    const collected = collectRouteTypePatterns(
      project.rootDir,
      project.pagesDirOption,
      project.inMemoryExtensions,
      project.locales,
    )
    const clientTypesPackage = project.frameworkTypesPackage.replace(/\/reactivity$/, '/client')
    const dts =
      collected.patterns.length > 0
        ? generateInferredRoutesDtsContent(collected.patterns, clientTypesPackage, project.locales)
        : null
    project.supplementalRoutesCache = {
      snapshotKey: snapshot.snapshotKey,
      dts,
      checkedAt: now,
      canonicalPagesRoot,
      knownPages: snapshot.knownPages,
      seenInBatch: new Set([canonicalFilePath]),
    }
    return dts
  } catch {
    project.supplementalRoutesCache = undefined
    return null
  }
}

export class ContentMapperProjectManager {
  private readonly projects = new Map<string, ContentMapperProjectState>()
  private readonly frameworkPkgCache = new Map<string, CachedFrameworkPkg>()
  private readonly generateVirtualTs: typeof generateVirtualTsForSfc

  constructor(deps?: ContentMapperProjectManagerDeps) {
    this.generateVirtualTs = deps?.generateVirtualTs ?? generateVirtualTsForSfc
  }

  openProject(params: OpenProjectParams): OpenProjectResult {
    const configFileName = params.configFileName
    const rootDir =
      configFileName.length > 0 ? path.dirname(path.resolve(configFileName)) : process.cwd()
    const canonicalRootDir = canonicalizeFsPath(rootDir)
    const frameworkTypesPackage =
      resolveFrameworkTypesPackageForDir(rootDir, this.frameworkPkgCache) ??
      DEFAULT_FRAMEWORK_TYPES_PACKAGE
    const aliases = extractTsconfigPathAliases(rootDir, params.compilerOptions)
    const resolver = createStaticDataResolver({
      root: rootDir,
      aliases,
      cacheMissing: false,
      validateCachedPaths: true,
    })
    const pagesDirOption = resolvePagesDirOption(params.options)
    const inMemoryExtensions = resolveInMemoryExtensions(params.options)

    this.projects.set(params.projectHandle, {
      projectHandle: params.projectHandle,
      configFileName,
      rootDir,
      canonicalRootDir,
      frameworkTypesPackage,
      resolver,
      pagesDirOption,
      inMemoryExtensions,
      locales: resolveLocalesOption(params.options),
    })

    return {}
  }

  closeProject(params: CloseProjectParams): null {
    this.projects.delete(params.projectHandle)
    return null
  }

  getProject(projectHandle: string): ContentMapperProjectState | undefined {
    return this.projects.get(projectHandle)
  }

  transform(params: TransformParams, positionEncoding: PositionEncoding): TransformResult {
    const project = this.projects.get(params.projectHandle)
    const resolvedFilePath = path.resolve(params.fileName)
    const canonicalFilePath = canonicalizeFsPath(resolvedFilePath)
    const fileDir = path.dirname(resolvedFilePath)
    const frameworkTypesPackage =
      resolveFrameworkTypesPackageForDir(fileDir, this.frameworkPkgCache) ??
      project?.frameworkTypesPackage ??
      DEFAULT_FRAMEWORK_TYPES_PACKAGE
    const resolver = project?.resolver ?? null
    const declarationOnly =
      NODE_MODULES_RE.test(params.fileName) ||
      NODE_MODULES_RE.test(canonicalFilePath) ||
      (project !== undefined &&
        project.configFileName.length > 0 &&
        !isPathInsideDir(canonicalFilePath, project.canonicalRootDir))
    const supplementalRoutesDts =
      !declarationOnly && project ? resolveSupplementalRoutesDts(project, canonicalFilePath) : null
    const supplemental: MappedOutput[] | undefined = supplementalRoutesDts
      ? [{ text: supplementalRoutesDts, extension: '.ts', mappings: [] }]
      : undefined

    try {
      const virtualRes = this.generateVirtualTs(params.content, params.fileName, {
        frameworkTypesPackage,
        resolver,
        declarationOnly,
        tolerant: true,
      })
      const mappings = encodeContentMapperSpans(
        virtualRes.code,
        params.content,
        virtualRes.spans,
        positionEncoding,
      )
      return {
        text: virtualRes.code,
        extension: '.ts',
        mappings,
        ...(supplemental ? { supplemental } : {}),
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      const diagnostics: ContentMapperDiagnostic[] = [
        {
          messageText: `Vue Static Content Mapper internal error: ${detail}`,
          start: 0,
          length: 0,
          code: CONTENT_MAPPER_INTERNAL_ERROR_CODE,
        },
      ]
      return {
        text: FALLBACK_VIRTUAL_TS,
        extension: '.ts',
        mappings: [],
        diagnostics,
        ...(supplemental ? { supplemental } : {}),
      }
    }
  }
}
