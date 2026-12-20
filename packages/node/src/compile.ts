import fs from 'node:fs'
import path from 'node:path'
import {
  compilePage,
  createCompilePageCache,
  formatCode,
  type CompiledAsset,
  type PageMeta,
  type StaticDataResolver,
} from '@vue-static-template/core'
import { createDefaultHtmlShell, injectHtmlShell } from './html-shell.js'
import { createNodeResolverWithCaches, type NodeResolverCaches } from './resolver.js'
import {
  collectModulePreloads,
  compileLocalModulesForNode,
  createLocalModuleCompileCache,
  rewriteScriptAssets,
} from './rewrite-imports.js'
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
  if (!rootPrefix) {
    return cleanFile
  }
  const normalizedPrefix = rootPrefix.endsWith('/') ? rootPrefix : `${rootPrefix}/`
  return `${normalizedPrefix}${cleanFile}`
}

function resolveTemplate(
  template: boolean | string | undefined,
  rootDir: string,
  caches?: NodeResolverCaches,
): { shellHtml: string; templateFile?: string } | null {
  if (!template) {
    return null
  }
  if (template === true) {
    return { shellHtml: createDefaultHtmlShell() }
  }
  if (RAW_HTML_TEMPLATE_RE.test(template)) {
    return { shellHtml: template }
  }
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
  if (!overrides) {
    return { ...base } as T
  }
  const merged: NodeCompileOptions = { ...base, ...overrides }
  if (base.props || overrides.props) {
    merged.props = { ...base.props, ...overrides.props }
  }
  if (base.alias || overrides.alias) {
    merged.alias = { ...base.alias, ...overrides.alias }
  }
  if (base.htmlAttrs || overrides.htmlAttrs) {
    merged.htmlAttrs = { ...base.htmlAttrs, ...overrides.htmlAttrs }
  }
  const metaOverride = mergeMetaOverrides(base.metaOverride, overrides.metaOverride)
  if (metaOverride) {
    merged.metaOverride = metaOverride
  }
  return merged as T
}

function wrapResolverWithSource(
  baseResolver: StaticDataResolver,
  virtualEntryPath: string,
  source: string,
): StaticDataResolver {
  const normalizedVirtual = path.resolve(virtualEntryPath)
  return {
    resolveImport: (specifier, importer) => baseResolver.resolveImport(specifier, importer),
    readFile: (filePath) => {
      if (path.resolve(filePath) === normalizedVirtual) {
        return source
      }
      return baseResolver.readFile(filePath)
    },
    loadStaticData: (filePath) => baseResolver.loadStaticData(filePath),
    ...(baseResolver.readBinaryFile
      ? { readBinaryFile: (filePath: string) => baseResolver.readBinaryFile!(filePath) }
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

function resolvePageEntryScripts(
  scripts: CompiledAsset[],
  explicitScriptFileName?: string,
  pagePrefix?: string,
): string[] {
  if (scripts.length === 0) return []
  const expectedPageScript = normalizeOutputPath(
    explicitScriptFileName ||
      `assets/js/pages/${pagePrefix ? pagePrefix.replace(/^\/+|\/+$/g, '') : 'index'}.js`,
  )
  const matched = scripts
    .map((s) => normalizeOutputPath(s.fileName))
    .filter(
      (fileName) =>
        fileName === expectedPageScript ||
        (!fileName.startsWith('assets/js/components/') &&
          !fileName.startsWith('assets/js/composables/') &&
          !fileName.startsWith('assets/js/utils/')),
    )
  if (matched.length > 0) {
    return matched
  }
  return [normalizeOutputPath(scripts[0]!.fileName)]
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

  const baseResolver =
    options.resolver ??
    createNodeResolverWithCaches(
      { rootDir, alias: options.alias, resolveAssetUrl: options.resolveAssetUrl },
      caches,
    )
  const resolver =
    inlineSource !== undefined
      ? wrapResolverWithSource(baseResolver, absEntry, inlineSource)
      : baseResolver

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
    compileCache: inlineSource === undefined ? caches?.compileCache : undefined,
  })

  const npmImports = [...compiled.npmImports]
  const usedFiles =
    inlineSource !== undefined
      ? compiled.usedFiles.filter((fp) => path.resolve(fp) !== absEntry || fs.existsSync(fp))
      : [...compiled.usedFiles]
  const localModuleScripts = compileLocalModulesForNode(
    compiled.localModules,
    resolver,
    npmImports,
    usedFiles,
    options.resolveImport,
    caches?.localModules,
  )
  const { scripts: rewrittenScripts, localDeps } = rewriteScriptAssets(
    [...compiled.scripts, ...localModuleScripts],
    npmImports,
    options.resolveImport,
  )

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
    if (templateInfo.templateFile && !usedFiles.includes(templateInfo.templateFile)) {
      usedFiles.push(templateInfo.templateFile)
    }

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
    const htmlFileName = normalizeOutputPath(options.htmlFileName ?? 'index.html')
    files[htmlFileName] = html

    if (!inlineCss) {
      for (const style of styles) {
        files[style.fileName] = style.code
      }
    }
    for (const script of scripts) {
      files[script.fileName] = script.code
    }
  } else {
    html = body
    for (const style of styles) {
      files[style.fileName] = style.code
    }
    for (const script of scripts) {
      files[script.fileName] = script.code
    }
  }

  return {
    html,
    body,
    css,
    styles,
    scripts,
    files,
    npmImports,
    usedFiles,
    ...(compiled.warnings ? { warnings: compiled.warnings } : {}),
    ...(compiled.meta ? { meta: compiled.meta } : {}),
  }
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
    compileCache: createCompilePageCache(),
    resolvers: new Map(),
    localModules: createLocalModuleCompileCache(),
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
      caches.compileCache?.clear()
      caches.resolvers?.clear()
      caches.localModules?.clear()
    },
  }
}
