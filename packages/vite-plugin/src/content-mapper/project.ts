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
import type {
  CloseProjectParams,
  MappedOutput,
  OpenProjectParams,
  OpenProjectResult,
  PositionEncoding,
  TransformParams,
  TransformResult,
} from './protocol.js'
import { encodeContentMapperSpans } from './spans.js'

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const FRAMEWORK_PACKAGES = [
  'vite-plugin-vue-static',
  '@vue-static-template/node',
  '@vue-static-template/core',
] as const
const DEFAULT_FRAMEWORK_TYPES_PACKAGE = '@vue-static-template/core/reactivity'
const FALLBACK_VIRTUAL_TS =
  'declare const __vstFallback: (props: Record<string, unknown>) => unknown\nexport default __vstFallback\n'

export interface ContentMapperProjectState {
  projectHandle: string
  configFileName: string
  rootDir: string
  canonicalRootDir: string
  frameworkTypesPackage: string
  resolver: StaticDataResolver
  pagesDirOption: string
  inMemoryExtensions: readonly ContentExtension[]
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
  cache: Map<string, string | null>,
): string | null {
  const visited: string[] = []
  let current = path.resolve(startDir)
  while (true) {
    if (cache.has(current)) {
      const hit = cache.get(current) ?? null
      for (const dir of visited) cache.set(dir, hit)
      return hit
    }
    visited.push(current)
    for (const pkgName of FRAMEWORK_PACKAGES) {
      const candidate = path.join(current, 'node_modules', ...pkgName.split('/'), 'package.json')
      if (fs.existsSync(candidate)) {
        const resolved = `${pkgName}/reactivity`
        for (const dir of visited) cache.set(dir, resolved)
        return resolved
      }
    }
    const parent = path.dirname(current)
    if (parent === current) {
      for (const dir of visited) cache.set(dir, null)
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

function resolveSupplementalRoutesDts(project: ContentMapperProjectState): string | null {
  if (project.configFileName.length === 0) return null
  const routesDtsPath = path.join(project.rootDir, '.vue-static', 'routes.d.ts')
  if (fs.existsSync(routesDtsPath)) return null
  const pagesRoot = path.isAbsolute(project.pagesDirOption)
    ? project.pagesDirOption
    : path.resolve(project.rootDir, project.pagesDirOption)
  try {
    if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) return null
    const collected = collectRouteTypePatterns(
      project.rootDir,
      project.pagesDirOption,
      project.inMemoryExtensions,
    )
    if (collected.patterns.length === 0) return null
    return generateInferredRoutesDtsContent(collected.patterns)
  } catch {
    return null
  }
}

export class ContentMapperProjectManager {
  private readonly projects = new Map<string, ContentMapperProjectState>()
  private readonly frameworkPkgCache = new Map<string, string | null>()

  openProject(params: OpenProjectParams): OpenProjectResult {
    const configFileName = params.configFileName
    const rootDir =
      configFileName.length > 0 ? path.dirname(path.resolve(configFileName)) : process.cwd()
    const canonicalRootDir = canonicalizeFsPath(rootDir)
    const frameworkTypesPackage =
      resolveFrameworkTypesPackageForDir(rootDir, this.frameworkPkgCache) ??
      DEFAULT_FRAMEWORK_TYPES_PACKAGE
    const aliases = extractTsconfigPathAliases(rootDir, params.compilerOptions)
    const resolver = createStaticDataResolver({ root: rootDir, aliases })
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
      !declarationOnly && project ? resolveSupplementalRoutesDts(project) : null
    const supplemental: MappedOutput[] | undefined = supplementalRoutesDts
      ? [{ text: supplementalRoutesDts, extension: '.ts', mappings: [] }]
      : undefined

    try {
      const virtualRes = generateVirtualTsForSfc(params.content, params.fileName, {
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
    } catch {
      return {
        text: FALLBACK_VIRTUAL_TS,
        extension: '.ts',
        mappings: [],
        ...(supplemental ? { supplemental } : {}),
      }
    }
  }
}
