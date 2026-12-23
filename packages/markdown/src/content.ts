import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
import path from 'node:path'
import { resolvePageHref, type HrefStaticRoutePattern } from '@vue-static-template/core'
import {
  getCachedFrontmatter,
  getCachedRenderedBody,
  getValidatedFrontmatter,
  resolveDiskCacheDir,
} from './cache/index.js'
import { unwrapContainersForMetadata } from './components/render-sfc.js'
import { isAsyncValidation } from './frontmatter.js'
import { extractExcerptFromHtml } from './rewrite.js'
import type {
  GetPagesOptions,
  MarkdownFrontmatterValidator,
  MarkdownHtmlPolicy,
  MarkdownPageEntry,
} from './types.js'

const ROUTE_GROUP_RE = /^\(.+\)$/

export interface ActiveMarkdownContext {
  root: string
  pagesDir: string
  cleanUrls: boolean
  explicitBase: string | null
  extensions?: readonly string[]
  frontmatter?: boolean
  gfm?: boolean
  headingIds?: boolean
  html?: MarkdownHtmlPolicy
  containerNames?: readonly string[]
  validateFrontmatter?: MarkdownFrontmatterValidator
  cache?: boolean | string
}

interface MarkdownContextStore {
  als: AsyncLocalStorage<ActiveMarkdownContext>
  lastContext?: ActiveMarkdownContext
}

const CONTEXT_STORE_KEY = Symbol.for('@vue-static-template/markdown:contextStore')

function getContextStore(): MarkdownContextStore {
  const g = globalThis as unknown as Record<symbol, MarkdownContextStore | undefined>
  let store = g[CONTEXT_STORE_KEY]
  if (!store) {
    store = { als: new AsyncLocalStorage<ActiveMarkdownContext>() }
    g[CONTEXT_STORE_KEY] = store
  }
  return store
}

export function setActiveMarkdownContext(ctx: ActiveMarkdownContext): void {
  const store = getContextStore()
  store.lastContext = { ...ctx }
}

export function runWithMarkdownContext<T>(ctx: ActiveMarkdownContext, fn: () => T): T {
  return getContextStore().als.run({ ...ctx }, fn)
}

function getActiveMarkdownContext(): ActiveMarkdownContext | null {
  const store = getContextStore()
  return store.als.getStore() ?? store.lastContext ?? null
}

function globToRegExp(pattern: string): RegExp {
  const clean = pattern.replace(/\\/g, '/').replace(/^(?:\.\/|\/)+/, '')
  let re = '^'
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!
    const next = clean[i + 1]
    if (ch === '*' && next === '*') {
      if (clean[i + 2] === '/') {
        re += '(?:.*/)?'
        i += 2
      } else {
        re += '.*'
        i += 1
      }
    } else if (ch === '*') {
      re += '[^/]*'
    } else if (ch === '?') {
      re += '[^/]'
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      re += `\\${ch}`
    } else {
      re += ch
    }
  }
  return new RegExp(`${re}$`)
}

function collectFilesRecursive(
  dir: string,
  handledExts: readonly string[],
  out: string[] = [],
): string[] {
  if (!fs.existsSync(dir)) return out
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectFilesRecursive(full, handledExts, out)
    else if (entry.isFile()) {
      const lower = entry.name.toLowerCase()
      if (handledExts.some((ext) => lower.endsWith(ext))) out.push(full)
    }
  }
  return out
}

/** Derive the logical route pattern and slug of a content file (route groups `(x)` are stripped). */
export function deriveMarkdownRoute(
  filePath: string,
  pagesRoot: string,
  handledExts: readonly string[],
): { route: string; slug: string } {
  const rel = path.relative(pagesRoot, filePath).replace(/\\/g, '/')
  const segs = rel.split('/').filter((seg) => !ROUTE_GROUP_RE.test(seg))
  const fileName = segs[segs.length - 1] ?? 'index.md'
  const lowerName = fileName.toLowerCase()
  const ext =
    [...handledExts]
      .sort((a, b) => b.length - a.length)
      .find((e) => lowerName.endsWith(e.toLowerCase())) ?? '.md'
  const slug = fileName.slice(0, -ext.length)
  const dirs = segs.slice(0, -1)
  const route =
    slug === 'index'
      ? dirs.length === 0
        ? '/'
        : `/${dirs.join('/')}/`
      : `/${[...dirs, slug].join('/')}`
  return { route, slug }
}

export async function getPages<Frontmatter extends object = Record<string, unknown>>(
  globPattern = '**/*.md',
  options: GetPagesOptions = {},
): Promise<MarkdownPageEntry<Frontmatter>[]> {
  const activeContext = getActiveMarkdownContext()
  const root = path.resolve(options.root ?? activeContext?.root ?? process.cwd())
  const pagesDir = options.pagesDir ?? activeContext?.pagesDir ?? 'src/pages'
  const pagesRoot = path.isAbsolute(pagesDir) ? pagesDir : path.resolve(root, pagesDir)
  const cleanUrls = options.cleanUrls ?? activeContext?.cleanUrls ?? false
  const explicitBase =
    options.base !== undefined ? options.base : (activeContext?.explicitBase ?? null)
  const handledExts = [...(activeContext?.extensions ?? ['.md'])].sort(
    (a, b) => b.length - a.length,
  )
  const lowerHandledExts = handledExts.map((ext) => ext.toLowerCase())
  const frontmatterEnabled = options.frontmatter ?? activeContext?.frontmatter ?? true
  const gfm = options.gfm ?? activeContext?.gfm ?? true
  const headingIds = options.headingIds ?? activeContext?.headingIds ?? true
  const validateFrontmatter = options.validateFrontmatter ?? activeContext?.validateFrontmatter
  const diskCacheDir = resolveDiskCacheDir(activeContext?.cache, root)
  const matcher = globToRegExp(globPattern)
  const files = collectFilesRecursive(pagesRoot, lowerHandledExts)
  const indexRoutes = new Set<string>()
  for (const filePath of files) {
    const rel = path.relative(pagesRoot, filePath).replace(/\\/g, '/')
    const segs = rel.split('/').filter((seg) => !ROUTE_GROUP_RE.test(seg))
    const name = segs[segs.length - 1] ?? ''
    const lowerName = name.toLowerCase()
    const ext = handledExts.find((e) => lowerName.endsWith(e.toLowerCase())) ?? '.md'
    const slug = name.slice(0, -ext.length)
    const dirs = segs.slice(0, -1)
    if (slug === 'index' && dirs.length > 0) indexRoutes.add(`/${dirs.join('/')}`)
  }
  const out: MarkdownPageEntry<Frontmatter>[] = []

  for (const filePath of files) {
    const rel = path.relative(pagesRoot, filePath).replace(/\\/g, '/')
    if (!matcher.test(rel)) continue

    const source = fs.readFileSync(filePath, 'utf-8')
    let parsed = getCachedFrontmatter(source, filePath, frontmatterEnabled)
    const derived = deriveMarkdownRoute(filePath, pagesRoot, handledExts)
    if (frontmatterEnabled && validateFrontmatter) {
      const validated = getValidatedFrontmatter(parsed, source, validateFrontmatter, {
        filePath,
        route: derived.route,
        slug: derived.slug,
      })
      parsed = isAsyncValidation(validated) ? await validated : validated
    }
    const containerNames =
      activeContext?.containerNames && activeContext.containerNames.length > 0
        ? activeContext.containerNames
        : undefined
    const metadataBody = containerNames
      ? unwrapContainersForMetadata(parsed.body, new Set(containerNames))
      : parsed.body
    // Highlight-agnostic entry shared with `transformPage()`; code blocks are never highlighted here and
    // the excerpt only needs text nodes, so no URL rewriting pass (and no filesystem probing) is needed.
    const rendered = await getCachedRenderedBody(metadataBody, {
      filePath,
      gfm,
      headingIds,
      ...(activeContext?.html !== undefined ? { html: activeContext.html } : {}),
      ...(containerNames ? { containerNames } : {}),
      ...(diskCacheDir ? { diskCacheDir } : {}),
    })
    const excerpt = extractExcerptFromHtml(rendered.html, parsed.frontmatter)

    const logicalRoute = derived.route
    const slug = derived.slug

    const resolvedPath = resolvePageHref(logicalRoute, undefined, {
      rootPrefix: explicitBase ?? '/',
      cleanUrls,
      indexRoutes,
    })

    out.push({
      path: resolvedPath,
      route: logicalRoute as HrefStaticRoutePattern,
      slug,
      frontmatter: parsed.frontmatter as Frontmatter,
      excerpt,
      headings: rendered.headings,
    })
  }

  return out
}
