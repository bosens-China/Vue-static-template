import fs from 'node:fs'
import path from 'node:path'
import {
  VueStaticCompileError,
  checkSfc,
  extractOxcModuleMetadata,
  findCompileOnlyMacroImports,
  validateEntryRequiredProps,
  type CompileDiagnostic,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { parseSync } from 'vite'
import { viteCompilerRuntime } from '../assets/helpers/site-session.js'
import {
  assertValidRouteSegmentBrackets,
  findCompanionPathsFile,
  hasDynamicParam,
} from '../assets/paths-loader.js'
import { locateCompileOnlyMacroImport } from '../diagnostics/macro-guard.js'
import { buildExtensionMap, findContentExtension } from '../extensions/index.js'
import { normalizeFsPath } from '../path-utils.js'
import {
  checkLayoutLocalesMeta,
  computeRouteFileNames,
  createStaticLangMultiLocaleWarning,
  resolveVuePageLocalesFromDisk,
  type InspectedPageMetaLocales,
} from '../routing/i18n-scan.js'
import {
  mergePrioritizedRoutes,
  needsLocalePrefix,
  resolveI18nOptions,
  type PrioritizedRouteCandidate,
} from '../routing/i18n.js'
import type { ContentExtension, VueStaticI18nOptions } from '../types.js'

const SKIP_DIRS = new Set(['node_modules', '.git', '.vite', '.vue-static', 'coverage'])
const SCRIPT_EXT_RE = /\.[cm]?[jt]s$/
const PATHS_FILE_RE = /\.paths\.[cm]?[jt]s$/
const ROUTE_GROUP_RE = /^\(.+\)$/

export function collectProjectFiles(
  root: string,
  outDirAbs: string,
): { vueFiles: string[]; scriptFiles: string[] } {
  const vueFiles: string[] = []
  const scriptFiles: string[] = []
  const normOut = normalizeFsPath(outDirAbs)
  const walk = (dir: string): void => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (
          SKIP_DIRS.has(entry.name) ||
          entry.name === 'dist' ||
          normalizeFsPath(full) === normOut
        ) {
          continue
        }
        walk(full)
      } else if (entry.isFile()) {
        if (entry.name.endsWith('.vue')) vueFiles.push(full)
        else if (
          SCRIPT_EXT_RE.test(entry.name) &&
          !PATHS_FILE_RE.test(entry.name) &&
          !entry.name.endsWith('.d.ts')
        ) {
          scriptFiles.push(full)
        }
      }
    }
  }
  walk(root)
  vueFiles.sort()
  scriptFiles.sort()
  return { vueFiles, scriptFiles }
}

export function scanProjectSourceFiles(
  vueFiles: readonly string[],
  scriptFiles: readonly string[],
  onDiag: (diag: CompileDiagnostic, defaultSeverity: 'error' | 'warn', source?: string) => void,
): void {
  for (const vueFile of vueFiles) {
    let source: string
    try {
      source = fs.readFileSync(vueFile, 'utf-8')
    } catch {
      continue
    }
    const checked = checkSfc(source, { filename: vueFile, runtime: viteCompilerRuntime })
    for (const err of checked.errors) onDiag(err, 'error', source)
    for (const warn of checked.warnings) onDiag(warn, 'warn', source)
  }

  for (const scriptFile of scriptFiles) {
    let code: string
    try {
      code = fs.readFileSync(scriptFile, 'utf-8')
    } catch {
      continue
    }
    const parsed = parseSync(scriptFile, code, {
      lang: scriptFile.endsWith('.ts') || scriptFile.endsWith('.mts') ? 'ts' : 'js',
      sourceType: 'module',
      preserveParens: false,
    })
    if (parsed.errors.length > 0) continue
    const moduleImports = extractOxcModuleMetadata(code, parsed.module).imports
    const forbidden = findCompileOnlyMacroImports(moduleImports)
    if (forbidden.length > 0) {
      onDiag(
        {
          code: 'EXTERNAL_COMPILE_ONLY_MACRO',
          file: scriptFile,
          ...(locateCompileOnlyMacroImport(code, moduleImports) ?? {}),
          message: `Compile-time macro(s) ${forbidden.map((m) => `\`${m}\``).join(', ')} cannot be imported at runtime in non-.vue modules.`,
        },
        'error',
        code,
      )
    }
  }
}

export function scanStaticPageStructure(params: {
  root: string
  pagesDirOption: string
  cleanUrls: boolean
  checkStaticRequiredProps: boolean
  extensions?: readonly ContentExtension[]
  i18n?: VueStaticI18nOptions
  resolver?: StaticDataResolver
  onDiag: (diag: CompileDiagnostic, defaultSeverity: 'error' | 'warn', source?: string) => void
}): number {
  const {
    root,
    pagesDirOption,
    cleanUrls,
    checkStaticRequiredProps,
    extensions,
    resolver,
    onDiag,
  } = params
  const i18n = resolveI18nOptions(params.i18n)
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(root, pagesDirOption)
  const extMap = buildExtensionMap(extensions)
  if (!fs.existsSync(pagesRoot) || !fs.statSync(pagesRoot).isDirectory()) {
    onDiag(
      {
        code: 'MISSING_PAGES_DIR',
        file: pagesRoot,
        severity: 'error',
        message: `Pages directory "${pagesDirOption}" not found (resolved: ${pagesRoot}).`,
      },
      'error',
    )
    return 0
  }

  let routeCount = 0
  const metaCache = new Map<string, InspectedPageMetaLocales>()
  const candidates: PrioritizedRouteCandidate<{
    entryFile: string
    routePath: string
    isVue: boolean
  }>[] = []

  const walk = (dir: string, urlSegments: string[], explicitLocale?: string): void => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
    const priority: 0 | 1 = explicitLocale ? 1 : 0
    for (const entry of entries) {
      if (!entry.isFile()) continue
      if (entry.name === 'layout.vue') {
        if (i18n) {
          const layoutFile = path.join(dir, entry.name)
          const layoutDiag = checkLayoutLocalesMeta(layoutFile, metaCache)
          if (layoutDiag) onDiag(layoutDiag, 'error')
        }
        continue
      }
      const isVue = entry.name.endsWith('.vue')
      const extMatch = isVue ? null : findContentExtension(entry.name, extMap)
      if (!isVue && !extMatch) continue
      const entryFile = path.join(dir, entry.name)
      const stem = isVue ? entry.name.slice(0, -4) : entry.name.slice(0, -extMatch!.ext.length)
      const rawSegments = [...urlSegments, stem]
      if (extMatch) {
        const invalidSeg = rawSegments.find((seg) => seg.includes('[') || seg.includes(']'))
        if (invalidSeg) {
          onDiag(
            {
              code: 'INVALID_ROUTE_SEGMENT',
              file: entryFile,
              severity: 'error',
              message: `Dynamic route segment "${invalidSeg}" is not supported for content extension file "${normalizeFsPath(path.relative(root, entryFile))}". Use a static filename or a .vue dynamic page with a companion .paths.ts file.`,
            },
            'error',
          )
          continue
        }
        routeCount++
        let source = ''
        try {
          source = fs.readFileSync(entryFile, 'utf-8')
          const inspected = extMatch.handler.inspectPage?.({
            filePath: entryFile,
            source,
            root,
            pagesRoot,
          })
          for (const w of inspected?.warnings ?? []) onDiag(w, 'warn', source)
        } catch (err) {
          if (err instanceof VueStaticCompileError) {
            onDiag(err.diagnostic, 'error', source || undefined)
          } else {
            onDiag(
              {
                code: 'INVALID_FRONTMATTER',
                file: entryFile,
                severity: 'error',
                message: err instanceof Error ? err.message : String(err),
              },
              'error',
              source || undefined,
            )
          }
        }
        const locale = i18n ? (explicitLocale ?? i18n.defaultLocale) : undefined
        const outputSegments =
          i18n && locale && needsLocalePrefix(i18n, locale) ? [locale, ...rawSegments] : rawSegments
        const { htmlFileName, routePath } = computeRouteFileNames(outputSegments, cleanUrls)
        candidates.push({
          htmlFileName,
          entryFile,
          priority,
          item: { entryFile, routePath, isVue: false },
        })
        continue
      }
      try {
        for (const seg of rawSegments) assertValidRouteSegmentBrackets(seg, entryFile)
      } catch (err) {
        onDiag(
          {
            code: 'INVALID_ROUTE_SEGMENT',
            file: entryFile,
            severity: 'error',
            message: err instanceof Error ? err.message : String(err),
          },
          'error',
        )
        continue
      }
      let targetLocales: readonly (string | undefined)[] = [undefined]
      let unlocalized = false
      if (i18n) {
        try {
          const resolved = resolveVuePageLocalesFromDisk({
            entryFile,
            explicitLocale,
            i18n,
            cache: metaCache,
          })
          targetLocales = resolved.targetLocales
          unlocalized = resolved.unlocalized
          if (
            !explicitLocale &&
            !unlocalized &&
            resolved.targetLocales.length >= 2 &&
            resolved.hasStaticLang
          ) {
            const inspected = metaCache.get(normalizeFsPath(path.resolve(entryFile)))
            const source = inspected?.source ?? fs.readFileSync(entryFile, 'utf-8')
            onDiag(
              createStaticLangMultiLocaleWarning({
                entryFile,
                root,
                targetLocales: resolved.targetLocales,
                loc: inspected?.staticLangLoc ?? inspected?.localesLoc,
                source,
              }),
              'warn',
              source,
            )
          }
        } catch (err) {
          if (err instanceof VueStaticCompileError) {
            onDiag(err.diagnostic, 'error')
          } else {
            onDiag(
              {
                code: 'INVALID_PAGE_META',
                file: entryFile,
                severity: 'error',
                message: err instanceof Error ? err.message : String(err),
              },
              'error',
            )
          }
          continue
        }
      }
      if (rawSegments.some((s) => hasDynamicParam(s))) {
        routeCount += targetLocales.length
        if (!findCompanionPathsFile(entryFile)) {
          onDiag(
            {
              code: 'MISSING_PATHS_FILE',
              file: entryFile,
              severity: 'error',
              message: `Dynamic page "${normalizeFsPath(path.relative(root, entryFile))}" is missing a companion "${stem}.paths.{ts,js,json}" file.`,
            },
            'error',
          )
        }
        continue
      }
      for (const locale of targetLocales) {
        const outputSegments =
          i18n && !unlocalized && locale && needsLocalePrefix(i18n, locale)
            ? [locale, ...rawSegments]
            : rawSegments
        const { htmlFileName, routePath } = computeRouteFileNames(outputSegments, cleanUrls)
        candidates.push({
          htmlFileName,
          entryFile,
          priority,
          item: { entryFile, routePath, isVue: true },
        })
      }
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (!explicitLocale && dir === pagesRoot && i18n?.localeSet.has(entry.name)) {
        walk(path.join(dir, entry.name), [], entry.name)
        continue
      }
      const nextSegments = ROUTE_GROUP_RE.test(entry.name)
        ? urlSegments
        : [...urlSegments, entry.name]
      walk(path.join(dir, entry.name), nextSegments, explicitLocale)
    }
  }
  walk(pagesRoot, [])

  const merged = mergePrioritizedRoutes(candidates, (existing, incoming) => {
    onDiag(
      {
        code: 'ROUTE_CONFLICT',
        file: incoming.entryFile,
        severity: 'error',
        message: `Route output conflict: "${normalizeFsPath(path.relative(root, existing.entryFile))}" and "${normalizeFsPath(path.relative(root, incoming.entryFile))}" both map to "${incoming.htmlFileName}".`,
      },
      'error',
    )
  })
  routeCount += merged.filter((m) => m.isVue).length

  if (checkStaticRequiredProps) {
    const checkedEntries = new Set<string>()
    for (const item of merged) {
      if (!item.isVue || checkedEntries.has(item.entryFile)) continue
      checkedEntries.add(item.entryFile)
      try {
        const source = fs.readFileSync(item.entryFile, 'utf-8')
        const propDiags = validateEntryRequiredProps({
          source,
          filePath: item.entryFile,
          implicitProps: ['rootPrefix'],
          displayFile: normalizeFsPath(path.relative(root, item.entryFile)),
          routePath: item.routePath,
          resolver,
        })
        for (const d of propDiags) onDiag(d, 'warn', source)
      } catch {
        // Unreadable or malformed SFC already reported by SFC validation pass
      }
    }
  }
  return routeCount
}
