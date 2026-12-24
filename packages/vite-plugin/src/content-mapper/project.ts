import fs from 'node:fs'
import path from 'node:path'
import { generateVirtualTsForSfc, type StaticDataResolver } from '@vue-static-template/core'
import type { Alias } from 'vite'
import { resolveFrameworkTypesPackage } from '../cli/typecheck-tsc.js'
import { createStaticDataResolver } from '../resolver.js'
import { syncProjectRoutesDts } from '../routing/routes-dts.js'
import type {
  CloseProjectParams,
  OpenProjectParams,
  OpenProjectResult,
  PositionEncoding,
  TransformParams,
  TransformResult,
} from './protocol.js'
import { encodeContentMapperSpans } from './spans.js'

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/
const FALLBACK_VIRTUAL_TS =
  'declare const __vstFallback: (props: Record<string, unknown>) => unknown\nexport default __vstFallback\n'

export interface ContentMapperProjectState {
  projectHandle: string
  configFileName: string
  rootDir: string
  frameworkTypesPackage: string
  resolver: StaticDataResolver
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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
    const firstTarget = rawTargets.find((item): item is string => typeof item === 'string')
    if (!firstTarget) continue
    if (pattern.endsWith('/*') && firstTarget.endsWith('/*')) {
      const findPrefix = pattern.slice(0, -1)
      const replacementPrefix = `${path.resolve(baseUrl, firstTarget.slice(0, -2))}${path.sep}`
      aliases.push({ find: findPrefix, replacement: replacementPrefix })
    } else if (!pattern.includes('*') && !firstTarget.includes('*')) {
      aliases.push({ find: pattern, replacement: path.resolve(baseUrl, firstTarget) })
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

function syncRoutesDtsOpportunistically(rootDir: string, pagesDirOption: string): void {
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(rootDir, pagesDirOption)
  try {
    if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) return
    syncProjectRoutesDts({
      root: rootDir,
      pagesDirOption,
      write: true,
      onWarn: () => {},
    })
  } catch {
    // Non-fatal: missing pages directory or read-only workspace should never break typechecking.
  }
}

export class ContentMapperProjectManager {
  private readonly projects = new Map<string, ContentMapperProjectState>()

  openProject(params: OpenProjectParams): OpenProjectResult {
    const configFileName = params.configFileName
    const rootDir =
      configFileName.length > 0 ? path.dirname(path.resolve(configFileName)) : process.cwd()
    const frameworkTypesPackage = resolveFrameworkTypesPackage(rootDir)
    const aliases = extractTsconfigPathAliases(rootDir, params.compilerOptions)
    const resolver = createStaticDataResolver({ root: rootDir, aliases })

    if (configFileName.length > 0) {
      syncRoutesDtsOpportunistically(rootDir, resolvePagesDirOption(params.options))
    }

    this.projects.set(params.projectHandle, {
      projectHandle: params.projectHandle,
      configFileName,
      rootDir,
      frameworkTypesPackage,
      resolver,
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
    const fallbackRoot = project?.rootDir ?? path.dirname(path.resolve(params.fileName))
    const frameworkTypesPackage =
      project?.frameworkTypesPackage ?? resolveFrameworkTypesPackage(fallbackRoot)
    const resolver = project?.resolver ?? null
    const declarationOnly = NODE_MODULES_RE.test(params.fileName)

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
      }
    } catch {
      return {
        text: FALLBACK_VIRTUAL_TS,
        extension: '.ts',
        mappings: [],
      }
    }
  }
}
