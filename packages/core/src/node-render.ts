import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { compilePage } from './compiler/compile-page.js'
import { formatCode } from './format.js'
import { nodeRuntime } from './runtime/node.js'
import type { CompiledAsset, PageMeta, StaticDataResolver } from './types.js'
import { escapeAttr, escapeTextNode } from './utils/html.js'

const RESOLVE_EXTENSIONS = ['.vue', '.json', '.mjs', '.js', '.cjs']
const INDEX_FILES = ['index.vue', 'index.json', 'index.mjs', 'index.js', 'index.cjs']

export interface NodeResolverOptions {
  /** Base directory for resolving default `@/` aliases and root-relative paths. Defaults to `process.cwd()`. */
  rootDir?: string
  /** Custom path alias map (e.g. `{ '@': '/abs/src', '#ui': '/abs/ui' }`). */
  alias?: Record<string, string>
}

export interface RenderHtmlDocumentOptions {
  /** Entry `.vue` file path (absolute, or relative to `rootDir` / `process.cwd()`). */
  entryFile: string
  /** Static props passed into the entry template (e.g. email recipient, order items). */
  props?: Record<string, unknown>
  /** Optional layout `.vue` files ordered outermost -> innermost. */
  layouts?: string[]
  /** Custom resolver. Defaults to `createNodeResolver({ rootDir, alias })`. */
  resolver?: StaticDataResolver
  /** Base directory used by the default Node.js resolver and relative `entryFile`. Defaults to `process.cwd()`. */
  rootDir?: string
  /** Custom path aliases passed to the default Node.js resolver. */
  alias?: Record<string, string>
  /** Page metadata override merged on top of `definePageMeta()`. */
  metaOverride?: PageMeta
  /** Fallback `<html lang>` when neither `definePageMeta` nor `metaOverride` sets `lang`. Defaults to `'zh-CN'`. */
  lang?: string
  /** Fallback `<title>` when neither `definePageMeta` nor `metaOverride` sets `title`. */
  title?: string
  /** Optional raw HTML snippet appended to `<head>` (e.g. extra `<meta>` or `<style>`). */
  extraHead?: string
  /** Inline all compiled page/component CSS into `<style>` in `<head>`. Defaults to `true`. */
  inlineStyles?: boolean
  /** Format the output HTML/CSS with Prettier. Defaults to `false` for faster batch/email rendering. */
  format?: boolean
}

export interface RenderHtmlDocumentResult {
  /** Complete standalone HTML document (`<!doctype html>...</html>`). */
  html: string
  /** Rendered inner HTML body without document shell. */
  bodyHtml: string
  /** Combined CSS across components and entry template. */
  css: string
  styles: CompiledAsset[]
  scripts: CompiledAsset[]
  usedFiles: string[]
  meta?: PageMeta
}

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

function resolveCandidate(basePath: string): string | null {
  if (isFile(basePath)) {
    return basePath
  }
  for (const ext of RESOLVE_EXTENSIONS) {
    const withExt = `${basePath}${ext}`
    if (isFile(withExt)) {
      return withExt
    }
  }
  for (const indexFile of INDEX_FILES) {
    const indexPath = path.join(basePath, indexFile)
    if (isFile(indexPath)) {
      return indexPath
    }
  }
  return null
}

function matchAlias(specifier: string, aliasEntries: Array<[string, string]>): string | null {
  for (const [find, replacement] of aliasEntries) {
    if (specifier === find) {
      return replacement
    }
    if (find.endsWith('/') && specifier.startsWith(find)) {
      return path.resolve(replacement, specifier.slice(find.length))
    }
    if (!find.endsWith('/') && specifier.startsWith(`${find}/`)) {
      return path.resolve(replacement, specifier.slice(find.length + 1))
    }
  }
  return null
}

function resolveBareVuePackage(
  specifier: string,
  importer: string,
  rootDir: string,
): string | null {
  if (!specifier.endsWith('.vue')) {
    return null
  }
  const bases = [importer, path.join(rootDir, 'package.json')]
  for (const base of bases) {
    try {
      const req = createRequire(base)
      const resolved = req.resolve(specifier)
      if (isFile(resolved)) {
        return resolved
      }
    } catch {
      // Try next resolution base
    }
  }
  return null
}

export function createNodeResolver(options: NodeResolverOptions = {}): StaticDataResolver {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const aliasEntries = Object.entries(options.alias ?? {})
    .filter(([key]) => key.length > 0)
    .map(([key, target]): [string, string] => [key, path.resolve(rootDir, target)])
    .sort((a, b) => b[0].length - a[0].length)

  return {
    resolveImport(specifier: string, importer: string): string | null {
      const aliased = matchAlias(specifier, aliasEntries)
      if (aliased !== null) {
        return resolveCandidate(aliased)
      }

      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        return resolveCandidate(path.resolve(path.dirname(importer), specifier))
      }

      if (path.isAbsolute(specifier)) {
        const direct = isFile(specifier) ? specifier : path.resolve(rootDir, specifier.slice(1))
        return resolveCandidate(direct)
      }

      if (specifier.startsWith('@/')) {
        return resolveCandidate(path.resolve(rootDir, 'src', specifier.slice(2)))
      }

      return resolveBareVuePackage(specifier, importer, rootDir)
    },

    readFile(filePath: string): string {
      return fs.readFileSync(filePath, 'utf-8')
    },

    async loadStaticData(filePath: string): Promise<Record<string, unknown>> {
      const ext = path.extname(filePath).toLowerCase()
      if (ext === '.vue') {
        throw new Error(
          `拒绝将 .vue 文件 "${filePath}" 作为静态数据执行，构建与模板渲染期绝不运行浏览器脚本。`,
        )
      }
      if (ext === '.json') {
        const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
        return isRecord(parsed) ? { ...parsed, default: parsed } : { default: parsed }
      }
      if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
        const loaded: unknown = await import(pathToFileURL(filePath).href)
        return isRecord(loaded) ? { ...loaded } : { default: loaded }
      }
      throw new Error(
        `纯 Node.js 默认解析器不支持直接加载 "${filePath}"（仅原生支持 .json/.js/.mjs/.cjs）。请改用 JSON/JS 模块、通过 props 传入数据，或传入自定义 resolver。`,
      )
    },
  }
}

function buildStandaloneHtml(params: {
  bodyHtml: string
  css: string
  lang: string
  title?: string
  meta?: PageMeta
  extraHead?: string
  inlineStyles: boolean
}): string {
  const headParts: string[] = [
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
  ]

  const finalTitle = params.meta?.title ?? params.title
  if (finalTitle) {
    headParts.push(`<title>${escapeTextNode(finalTitle)}</title>`)
  }
  if (params.meta?.description) {
    headParts.push(`<meta name="description" content="${escapeAttr(params.meta.description)}" />`)
  }
  if (params.meta?.meta) {
    for (const [key, value] of Object.entries(params.meta.meta)) {
      const attrName = key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name'
      headParts.push(`<meta ${attrName}="${escapeAttr(key)}" content="${escapeAttr(value)}" />`)
    }
  }
  if (params.extraHead && params.extraHead.trim().length > 0) {
    headParts.push(params.extraHead.trim())
  }
  if (params.inlineStyles && params.css.trim().length > 0) {
    const safeCss = params.css.replace(/<\/style/gi, '<\\/style')
    headParts.push(`<style>\n${safeCss}\n</style>`)
  }

  return [
    '<!doctype html>',
    `<html lang="${escapeAttr(params.lang)}">`,
    '<head>',
    ...headParts,
    '</head>',
    '<body>',
    params.bodyHtml,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

export async function renderHtmlDocument(
  options: RenderHtmlDocumentOptions,
): Promise<RenderHtmlDocumentResult> {
  const rootDir = path.resolve(options.rootDir ?? process.cwd())
  const entryFile = path.isAbsolute(options.entryFile)
    ? options.entryFile
    : path.resolve(rootDir, options.entryFile)
  const layouts = options.layouts?.map((layoutFile) =>
    path.isAbsolute(layoutFile) ? layoutFile : path.resolve(rootDir, layoutFile),
  )
  const shouldFormat = options.format ?? false
  const inlineStyles = options.inlineStyles ?? true
  const resolver = options.resolver ?? createNodeResolver({ rootDir, alias: options.alias })

  const compiled = await compilePage({
    entryFile,
    props: options.props,
    layouts,
    metaOverride: options.metaOverride,
    resolver,
    format: shouldFormat,
    runtime: nodeRuntime,
  })

  const css = compiled.styles
    .map((style) => style.code.trim())
    .filter(Boolean)
    .join('\n\n')
  const lang = compiled.meta?.lang ?? options.lang ?? 'zh-CN'
  const rawDocument = buildStandaloneHtml({
    bodyHtml: compiled.html,
    css,
    lang,
    title: options.title,
    meta: compiled.meta,
    extraHead: options.extraHead,
    inlineStyles,
  })
  const html = shouldFormat ? await formatCode(rawDocument, 'html', nodeRuntime) : rawDocument

  return {
    html,
    bodyHtml: compiled.html,
    css,
    styles: compiled.styles,
    scripts: compiled.scripts,
    usedFiles: compiled.usedFiles,
    ...(compiled.meta ? { meta: compiled.meta } : {}),
  }
}
