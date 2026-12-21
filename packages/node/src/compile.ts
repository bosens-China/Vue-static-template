import fs from 'node:fs'
import path from 'node:path'
import {
  compilePage,
  createCompilePageCache,
  formatCode,
  type CompilePageCache,
  type CompiledAsset,
  type PageMeta,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { createDefaultHtmlShell, injectHtmlShell } from './html-shell.js'
import {
  allocateCacheEpoch,
  clearCjsRequireCache,
  compileContextStorage,
  createNodeResolverWithCaches,
  type NodeResolverCaches,
} from './resolver.js'
import {
  collectModulePreloads,
  compileLocalModulesForNode,
  createLocalModuleCompileCache,
  rewriteScriptAssets,
  type NodeLocalModule,
} from './rewrite-imports.js'
import {
  checkNodeEntryRequiredProps,
  mergeNodeCompileWarnings,
  resolvePageEntryScripts,
} from './utils/props-check.js'
import type {
  CreateCompilerOptions,
  NodeCompileOptions,
  NodeCompileResult,
  NodeCompileSourceOptions,
  NodeCompiler,
} from './types.js'

const RAW_HTML_TEMPLATE_RE = /<html\b|<!doctype\b/i

function normalizeOutputPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\/+/, '')
}

function joinAssetUrl(rootPrefix: string, fileName: string): string {
  const cleanFile = normalizeOutputPath(fileName)
  if (!rootPrefix) return cleanFile
  const normalizedPrefix = rootPrefix.endsWith('/') ? rootPrefix : `${rootPrefix}/`
  return `${normalizedPrefix}${cleanFile}`
}

function resolveTemplate(
  template: boolean | string | undefined,
  rootDir: string,
  caches?: NodeResolverCaches,
): { shellHtml: string; templateFile?: string } | null {
  if (!template) return null
  if (template === true) return { shellHtml: createDefaultHtmlShell() }
  if (RAW_HTML_TEMPLATE_RE.test(template)) return { shellHtml: template }
  const absPath = path.isAbsolute(template) ? template : path.resolve(rootDir, template)
  if (caches?.files.has(absPath)) {
    return { shellHtml: caches.files.get(absPath)!, templateFile: absPath }
  }
  const content = fs.readFileSync(absPath, 'utf-8')
  caches?.files.set(absPath, content)
  return { shellHtml: content, templateFile: absPath }
}

function mergeMetaOverrides(base?: PageMeta, overrides?: PageMeta): PageMeta | undefined {
  if (!base && !overrides) return undefined
  const merged: PageMeta = { ...base, ...overrides }
  if (base?.meta || overrides?.meta) {
    merged.meta = { ...base?.meta, ...overrides?.meta }
  }
  return merged
}

function mergeCompileOptions<T extends NodeCompileOptions>(
  base: NodeCompileOptions,
  overrides?: T,
): T {
  if (!overrides) return { ...base } as T
  const merged: NodeCompileOptions = { ...base, ...overrides }
  if (base.props || overrides.props) merged.props = { ...base.props, ...overrides.props }
  if (base.alias || overrides.alias) merged.alias = { ...base.alias, ...overrides.alias }
  if (base.htmlAttrs || overrides.htmlAttrs) {
    merged.htmlAttrs = { ...base.htmlAttrs, ...overrides.htmlAttrs }
  }
  const metaOverride = mergeMetaOverrides(base.metaOverride, overrides.metaOverride)
  if (metaOverride) merged.metaOverride = metaOverride
  return merged as T
}

function wrapResolverForCompile(
  baseResolver: StaticDataResolver,
  trackedUsedFiles: Set<string>,
  virtualEntry?: { filePath: string; source: string },
): StaticDataResolver {
  const normalizedVirtual = virtualEntry ? path.resolve(virtualEntry.filePath) : null
  return {
    resolveImport: (specifier, importer) => baseResolver.resolveImport(specifier, importer),
    ...(baseResolver.resolveTypeImport
      ? { resolveTypeImport: (s: string, i: string) => baseResolver.resolveTypeImport!(s, i) }
      : {}),
    readFile: (filePath) => {
      const resolved = path.resolve(filePath)
      if (normalizedVirtual && resolved === normalizedVirtual) {
        return virtualEntry!.source
      }
      const content = baseResolver.readFile(filePath)
      trackedUsedFiles.add(resolved)
      return content
    },
    loadStaticData: (filePath) => baseResolver.loadStaticData(filePath),
    ...(baseResolver.readBinaryFile
      ? {
          readBinaryFile: (filePath: string) => {
            const buf = baseResolver.readBinaryFile!(filePath)
            trackedUsedFiles.add(path.resolve(filePath))
            return buf
          },
        }
      : {}),
    ...(baseResolver.resolveAssetUrl
      ? {
          resolveAssetUrl: (
            filePath: string,
            options: Parameters<NonNullable<StaticDataResolver['resolveAssetUrl']>>[1],
          ) => baseResolver.resolveAssetUrl!(filePath, options),
        }
      : {}),
  }
}

function getCompileCacheForResolver(
  caches: NodeResolverCaches | undefined,
  baseResolver: StaticDataResolver,
): CompilePageCache | undefined {
  if (!caches?.compileCaches) return undefined
  let compileCache = caches.compileCaches.get(baseResolver)
  if (!compileCache) {
    compileCache = createCompilePageCache()
    caches.compileCaches.set(baseResolver, compileCache)
  }
  return compileCache
}

async function compileInternal(
  entryFile: string,
  options: NodeCompileOptions,
  inlineSource?: string,
  caches?: NodeResolverCaches,
): Promise<NodeCompileResult> {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const absEntry = path.isAbsolute(entryFile) ? entryFile : path.resolve(rootDir, entryFile)
  const layouts = options.layouts?.map((layoutFile) =>
    path.isAbsolute(layoutFile) ? layoutFile : path.resolve(rootDir, layoutFile),
  )
  const formatOption = options.format ?? true
  const rootPrefix = options.rootPrefix ?? './'
  const epoch = caches?.epoch ?? allocateCacheEpoch()
  const trackedUsedFiles = new Set<string>()

  return compileContextStorage.run(
    { rootPrefix, epoch, usedFiles: trackedUsedFiles, cjsFiles: caches?.cjsFiles },
    async () => {
      const baseResolver =
        options.resolver ??
        createNodeResolverWithCaches(
          { rootDir, alias: options.alias, rootPrefix, resolveAssetUrl: options.resolveAssetUrl },
          caches,
        )
      const resolver = wrapResolverForCompile(
        baseResolver,
        trackedUsedFiles,
        inlineSource !== undefined ? { filePath: absEntry, source: inlineSource } : undefined,
      )
      let reqCache = caches?.requiredPropsCaches?.get(baseResolver)
      if (!reqCache && caches?.requiredPropsCaches) {
        reqCache = new Map()
        caches.requiredPropsCaches.set(baseResolver, reqCache)
      }
      const entryWarnings = checkNodeEntryRequiredProps({
        absEntry,
        rootDir,
        inlineSource,
        props: options.props,
        resolver,
        requiredPropsCache: reqCache,
        trackedUsedFiles,
        strictProps: options.strictProps,
        onWarn: options.onWarn,
      })

      const compiled = await compilePage({
        entryFile: absEntry,
        props: options.props,
        layouts,
        resolver,
        format: false,
        pagePrefix: options.pagePrefix,
        routePath: options.routePath,
        metaOverride: options.metaOverride,
        styleFileName: options.styleFileName,
        scriptFileName: options.scriptFileName,
        rootPrefix,
        compileCache:
          inlineSource === undefined ? getCompileCacheForResolver(caches, baseResolver) : undefined,
      })

      const npmImports = [...compiled.npmImports]
      const shouldKeepUsedFile = (fp: string): boolean =>
        inlineSource === undefined || path.resolve(fp) !== absEntry || fs.existsSync(fp)

      const usedFiles: string[] = []
      const addUsedFile = (fp: string): void => {
        if (shouldKeepUsedFile(fp) && !usedFiles.includes(fp)) usedFiles.push(fp)
      }
      for (const fp of compiled.usedFiles) addUsedFile(fp)
      for (const fp of trackedUsedFiles) addUsedFile(fp)

      const existingFileNames = new Set<string>([
        ...compiled.scripts.map((s) => normalizeOutputPath(s.fileName)),
        ...(compiled.localModules ?? []).map((m) => normalizeOutputPath(m.fileName)),
      ])
      const extraLocalModules: NodeLocalModule[] = []
      const pageRewritten = rewriteScriptAssets(
        compiled.scripts,
        npmImports,
        options.resolveImport,
        {
          entryFile: absEntry,
          resolver,
          initialLocalModules: compiled.localModules,
          existingFileNames,
          extraLocalModules,
        },
      )
      const allLocalModules = [...(compiled.localModules ?? []), ...extraLocalModules]
      const localCompiled = compileLocalModulesForNode({
        localModules: allLocalModules,
        resolver,
        cacheKeyResolver: baseResolver,
        rootPrefix,
        npmImports,
        usedFiles,
        resolveImport: options.resolveImport,
        cache: caches?.localModules,
      })
      for (const fp of trackedUsedFiles) addUsedFile(fp)

      const rewrittenScripts = [...pageRewritten.scripts, ...localCompiled.scripts]
      const localDeps = new Map([...pageRewritten.localDeps, ...localCompiled.localDeps])

      const styles: CompiledAsset[] = await Promise.all(
        compiled.styles.map(async (style) => ({
          fileName: normalizeOutputPath(style.fileName),
          code: await formatCode(style.code, 'css', formatOption),
        })),
      )

      const scripts: CompiledAsset[] = await Promise.all(
        rewrittenScripts.map(async (script) => ({
          fileName: normalizeOutputPath(script.fileName),
          code: await formatCode(script.code, 'js', formatOption),
        })),
      )

      const css = styles
        .map((style) => style.code.trim())
        .filter(Boolean)
        .join('\n\n')

      const body = await formatCode(compiled.html, 'html', formatOption)
      const templateInfo = resolveTemplate(options.template, rootDir, caches)
      const files: Record<string, string> = {}

      let html: string
      if (templateInfo) {
        if (templateInfo.templateFile) addUsedFile(templateInfo.templateFile)
        const inlineCss = options.inlineCss ?? false
        const entryScripts = resolvePageEntryScripts(
          scripts,
          options.scriptFileName,
          options.pagePrefix,
        )
        const preloadFiles = collectModulePreloads(entryScripts, scripts, localDeps)

        const assembled = injectHtmlShell(templateInfo.shellHtml, {
          bodyHtml: compiled.html,
          styleHrefs: inlineCss ? [] : styles.map((s) => joinAssetUrl(rootPrefix, s.fileName)),
          inlineStyles: inlineCss && css ? [css] : [],
          modulePreloadHrefs: preloadFiles.map((fileName) => joinAssetUrl(rootPrefix, fileName)),
          scriptSrcs: entryScripts.map((fileName) => joinAssetUrl(rootPrefix, fileName)),
          meta: compiled.meta,
          lang: options.lang,
          title: options.title,
          htmlAttrs: options.htmlAttrs,
          head: options.head,
          body: options.body,
        })

        html = await formatCode(assembled, 'html', formatOption)
        files[normalizeOutputPath(options.htmlFileName ?? 'index.html')] = html
        if (!inlineCss) {
          for (const style of styles) files[style.fileName] = style.code
        }
        for (const script of scripts) files[script.fileName] = script.code
      } else {
        html = body
        for (const style of styles) files[style.fileName] = style.code
        for (const script of scripts) files[script.fileName] = script.code
      }

      const warnings = mergeNodeCompileWarnings(entryWarnings, compiled.warnings, options.onWarn)
      return {
        html,
        body,
        css,
        styles,
        scripts,
        files,
        npmImports,
        usedFiles,
        ...(warnings ? { warnings } : {}),
        ...(compiled.meta ? { meta: compiled.meta } : {}),
      }
    },
  )
}

export function compileFile(
  entryFile: string,
  options: NodeCompileOptions = {},
): Promise<NodeCompileResult> {
  return compileInternal(entryFile, options)
}

export function compileSource(
  source: string,
  options: NodeCompileSourceOptions = {},
): Promise<NodeCompileResult> {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const virtualFile = options.filePath ?? path.join(rootDir, '__inline__.vue')
  return compileInternal(virtualFile, options, source)
}

export function createCompiler(baseOptions: CreateCompilerOptions = {}): NodeCompiler {
  const caches: NodeResolverCaches = {
    files: new Map(),
    compileCaches: new WeakMap(),
    requiredPropsCaches: new WeakMap(),
    resolvers: new Map(),
    localModules: createLocalModuleCompileCache(),
    cjsFiles: new Set(),
    epoch: allocateCacheEpoch(),
  }

  return {
    compile(entryFile: string, overrides?: NodeCompileOptions): Promise<NodeCompileResult> {
      const merged = mergeCompileOptions(baseOptions, overrides)
      return compileInternal(entryFile, merged, undefined, caches)
    },

    compileSource(
      source: string,
      overrides?: NodeCompileSourceOptions,
    ): Promise<NodeCompileResult> {
      const merged = mergeCompileOptions(baseOptions, overrides)
      const rootDir = path.resolve(merged.rootDir ?? process.cwd())
      const virtualFile = merged.filePath ?? path.join(rootDir, '__inline__.vue')
      return compileInternal(virtualFile, merged, source, caches)
    },

    clearCache(): void {
      caches.files.clear()
      caches.compileCaches = new WeakMap()
      caches.requiredPropsCaches = new WeakMap()
      caches.resolvers?.clear()
      caches.localModules?.clear()
      clearCjsRequireCache(caches.cjsFiles)
      caches.epoch = allocateCacheEpoch()
    },
  }
}
