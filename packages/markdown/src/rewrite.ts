import fs from 'node:fs'
import path from 'node:path'
import { isStaticAssetPath, resolvePageHref } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import MagicString from 'magic-string'
import type { ContentTransformContext } from 'vite-plugin-vue-static'
import { decodeHtmlEntities } from './render.js'
import type { MarkdownI18nConfig } from './types.js'

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const ROUTE_GROUP_RE = /^\(.+\)$/
const MEDIA_ATTRS: Readonly<Record<string, ReadonlySet<string>>> = {
  img: new Set(['src']),
  source: new Set(['src']),
  video: new Set(['src', 'poster']),
  audio: new Set(['src']),
}
const IGNORED_EXCERPT_TAGS = new Set(['script', 'style'])

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function splitSuffix(url: string): { pathPart: string; suffix: string } {
  const qIdx = url.indexOf('?')
  const hIdx = url.indexOf('#')
  if (qIdx === -1 && hIdx === -1) return { pathPart: url, suffix: '' }
  const cut = qIdx === -1 ? hIdx : hIdx === -1 ? qIdx : Math.min(qIdx, hIdx)
  return { pathPart: url.slice(0, cut), suffix: url.slice(cut) }
}

export type MarkdownRewriteContext = Pick<
  ContentTransformContext,
  | 'root'
  | 'filePath'
  | 'pagesRoot'
  | 'rootPrefix'
  | 'cleanUrls'
  | 'resolveAssetUrl'
  | 'resolvePublicAsset'
  | 'resolveImageDimensions'
>

export interface DerivedMarkdownRoute {
  /** Logical route pattern (route groups `(x)` and leading configured `<locale>/` stripped). */
  route: string
  /** Physical emitted route path (re-applies `<locale>/` when prefixed). */
  physicalRoute: string
  slug: string
  locale?: string
}

/** Derive logical and physical routes, slug, and optional locale for a content file. */
export function deriveMarkdownRoute(
  filePath: string,
  pagesRoot: string,
  handledExts: readonly string[],
  i18n?: MarkdownI18nConfig,
): DerivedMarkdownRoute {
  const rel = path.relative(pagesRoot, filePath).replace(/\\/g, '/')
  const rawSegs = rel.split('/').filter((seg) => seg.length > 0)
  const fileName = rawSegs[rawSegs.length - 1] ?? 'index.md'
  const lowerName = fileName.toLowerCase()
  const ext =
    [...handledExts]
      .sort((a, b) => b.length - a.length)
      .find((e) => lowerName.endsWith(e.toLowerCase())) ?? '.md'
  const slug = fileName.slice(0, -ext.length)
  const rawDirSegs = rawSegs.slice(0, -1)
  const formatRoute = (dirs: readonly string[]): string =>
    slug === 'index'
      ? dirs.length === 0
        ? '/'
        : `/${dirs.join('/')}/`
      : `/${[...dirs, slug].join('/')}`

  if (!i18n) {
    const route = formatRoute(rawDirSegs.filter((seg) => !ROUTE_GROUP_RE.test(seg)))
    return { route, physicalRoute: route, slug }
  }

  // Only a top-level physical `<locale>/` directory under `pagesRoot` is an explicit locale root
  // (matching `vite-plugin` `pages.ts`); `(group)/<locale>/` stays in `defaultLocale`.
  const hasLeadingLocale = rawDirSegs.length > 0 && i18n.locales.includes(rawDirSegs[0]!)
  const locale = hasLeadingLocale ? rawDirSegs[0]! : i18n.defaultLocale
  const logicalDirs = (hasLeadingLocale ? rawDirSegs.slice(1) : rawDirSegs).filter(
    (seg) => !ROUTE_GROUP_RE.test(seg),
  )
  const route = formatRoute(logicalDirs)
  const shouldPrefix = i18n.prefixDefaultLocale || locale !== i18n.defaultLocale
  const physicalDirs = shouldPrefix ? [locale, ...logicalDirs] : logicalDirs
  return {
    route,
    physicalRoute: formatRoute(physicalDirs),
    slug,
    locale,
  }
}

function isRelativeOrRootLocal(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') || SCHEME_RE.test(trimmed)) {
    return false
  }
  return (
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('/') ||
    !trimmed.startsWith('data:')
  )
}

export interface MarkdownUrlResolvers {
  usedFiles: string[]
  resolveMediaUrl: (rawUrl: string) => string | null
  resolveLocalMediaPath: (rawUrl: string) => string | null
  resolveImageFilePath: (rawUrl: string) => string | null
  resolveInternalDocHref: (rawUrl: string) => string | null
}

export function createMarkdownUrlResolvers(params: {
  ctx: MarkdownRewriteContext
  handledExts?: readonly string[]
  i18n?: MarkdownI18nConfig
}): MarkdownUrlResolvers {
  const { ctx, i18n } = params
  const handledExts = [...(params.handledExts ?? ['.md'])].sort((a, b) => b.length - a.length)
  const usedFiles: string[] = []
  const fileDir = path.dirname(ctx.filePath)
  const resolvedRoot = path.resolve(ctx.root)
  const resolvedPagesRoot = path.resolve(ctx.pagesRoot)

  const resolveLocalMediaPath = (rawUrl: string): string | null => {
    if (!isRelativeOrRootLocal(rawUrl)) return null
    const { pathPart } = splitSuffix(rawUrl.trim())
    if (!pathPart || pathPart.startsWith('/')) return null
    const absAsset = path.resolve(fileDir, safeDecodeURIComponent(pathPart))
    if (!fs.existsSync(absAsset)) return null
    let realRoot: string
    let realAsset: string
    try {
      realRoot = fs.realpathSync(resolvedRoot)
      realAsset = fs.realpathSync(absAsset)
    } catch {
      return null
    }
    const relFromRoot = path.relative(realRoot, realAsset)
    if (relFromRoot.startsWith('..') || path.isAbsolute(relFromRoot)) return null
    if (!fs.statSync(realAsset).isFile() || !isStaticAssetPath(realAsset)) return null
    const relLogical = path.relative(resolvedRoot, absAsset)
    return relLogical.startsWith('..') || path.isAbsolute(relLogical) ? realAsset : absAsset
  }

  const resolveMediaUrl = (rawUrl: string): string | null => {
    if (!ctx.resolveAssetUrl) return null
    const targetAsset = resolveLocalMediaPath(rawUrl)
    if (!targetAsset) return null
    const { suffix } = splitSuffix(rawUrl.trim())
    usedFiles.push(targetAsset)
    return `${ctx.resolveAssetUrl(targetAsset, { rootPrefix: ctx.rootPrefix, mode: 'asset' })}${suffix}`
  }

  const resolveInternalDocHref = (rawUrl: string): string | null => {
    if (!isRelativeOrRootLocal(rawUrl)) return null
    const { pathPart, suffix } = splitSuffix(rawUrl.trim())
    if (!pathPart) return null
    const lower = pathPart.toLowerCase()
    const matchedExt = handledExts.find((ext) => lower.endsWith(ext.toLowerCase()))
    if (!matchedExt) return null
    const decoded = safeDecodeURIComponent(pathPart)
    const targetAbs = decoded.startsWith('/')
      ? path.resolve(resolvedPagesRoot, decoded.slice(1))
      : path.resolve(fileDir, decoded)
    const relFromPages = path.relative(resolvedPagesRoot, targetAbs)
    if (relFromPages.startsWith('..') || path.isAbsolute(relFromPages)) return null
    const derived = deriveMarkdownRoute(targetAbs, resolvedPagesRoot, [matchedExt], i18n)
    return resolvePageHref(`${derived.physicalRoute}${suffix}`, undefined, {
      rootPrefix: ctx.rootPrefix,
      cleanUrls: ctx.cleanUrls,
    })
  }

  const resolveImageFilePath = (rawUrl: string): string | null => {
    const trimmed = rawUrl.trim()
    if (!trimmed) return null
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return ctx.resolvePublicAsset?.(trimmed) ?? null
    }
    return resolveLocalMediaPath(trimmed)
  }

  return {
    usedFiles,
    resolveMediaUrl,
    resolveLocalMediaPath,
    resolveImageFilePath,
    resolveInternalDocHref,
  }
}

export function extractExcerptFromHtml(html: string, frontmatter: Record<string, unknown>): string {
  const fmExcerpt =
    typeof frontmatter.description === 'string' && frontmatter.description.trim()
      ? frontmatter.description.trim()
      : typeof frontmatter.excerpt === 'string' && frontmatter.excerpt.trim()
        ? frontmatter.excerpt.trim()
        : undefined
  if (fmExcerpt) return fmExcerpt

  let inHeading = 0
  let inPre = 0
  let inIgnored = 0
  let excerptChunks = ''
  let excerptDone = false

  const parser = new Parser(
    {
      onopentag(name) {
        const lower = name.toLowerCase()
        if (IGNORED_EXCERPT_TAGS.has(lower)) {
          inIgnored++
          return
        }
        if (/^h[1-6]$/.test(lower)) {
          if (excerptChunks.trim()) excerptDone = true
          inHeading++
        }
        if (lower === 'pre') {
          if (excerptChunks.trim()) excerptDone = true
          inPre++
        }
      },
      ontext(chunk) {
        if (
          !excerptDone &&
          inHeading === 0 &&
          inPre === 0 &&
          inIgnored === 0 &&
          excerptChunks.length < 240
        ) {
          excerptChunks += chunk
        }
      },
      onclosetag(name) {
        const lower = name.toLowerCase()
        if (IGNORED_EXCERPT_TAGS.has(lower) && inIgnored > 0) {
          inIgnored--
          return
        }
        if (/^h[1-6]$/.test(lower) && inHeading > 0) inHeading--
        if (lower === 'pre' && inPre > 0) inPre--
        if (lower === 'p' && excerptChunks.trim()) excerptDone = true
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true, decodeEntities: false },
  )
  parser.end(html)
  return decodeHtmlEntities(excerptChunks).replace(/\s+/g, ' ').trim().slice(0, 200)
}

export function rewriteMarkdownHtmlAndExcerpt(params: {
  html: string
  frontmatter: Record<string, unknown>
  ctx: MarkdownRewriteContext
  handledExts?: readonly string[]
  i18n?: MarkdownI18nConfig
}): { html: string; excerpt: string; usedFiles: string[] } {
  const { html, frontmatter, ctx, i18n } = params
  const handledExts = params.handledExts ?? ['.md']
  const s = new MagicString(html)
  const { usedFiles, resolveMediaUrl, resolveImageFilePath, resolveInternalDocHref } =
    createMarkdownUrlResolvers({
      ctx,
      handledExts,
      ...(i18n ? { i18n } : {}),
    })

  let parserRef!: Parser
  let currentTag = ''
  let currentImgAbs: string | null = null
  let currentImgHasWidth = false
  let currentImgHasHeight = false
  const parser = new Parser(
    {
      onparserinit(instance) {
        parserRef = instance
      },
      onopentagname(name) {
        currentTag = name.toLowerCase()
        if (currentTag === 'img') {
          currentImgAbs = null
          currentImgHasWidth = false
          currentImgHasHeight = false
        }
      },
      onattribute(name, value) {
        const lowerAttr = name.toLowerCase()
        if (currentTag === 'img') {
          if (lowerAttr === 'width') currentImgHasWidth = true
          else if (lowerAttr === 'height') currentImgHasHeight = true
          else if (lowerAttr === 'src' && ctx.resolveImageDimensions) {
            currentImgAbs = resolveImageFilePath(value)
            if (currentImgAbs) usedFiles.push(currentImgAbs)
          }
        }
        let nextUrl: string | null = null
        if (currentTag === 'a' && lowerAttr === 'href') {
          nextUrl = resolveInternalDocHref(value)
        } else if (MEDIA_ATTRS[currentTag]?.has(lowerAttr)) {
          nextUrl = resolveMediaUrl(value)
        }
        if (nextUrl !== null && nextUrl !== value) {
          s.overwrite(parserRef.startIndex, parserRef.endIndex, `${name}="${escapeAttr(nextUrl)}"`)
        }
      },
      onopentag(name) {
        if (
          name.toLowerCase() !== 'img' ||
          !ctx.resolveImageDimensions ||
          !currentImgAbs ||
          currentImgHasWidth ||
          currentImgHasHeight
        ) {
          return
        }
        const dims = ctx.resolveImageDimensions(currentImgAbs)
        if (
          !dims ||
          !Number.isFinite(dims.width) ||
          !Number.isFinite(dims.height) ||
          dims.width <= 0 ||
          dims.height <= 0
        ) {
          return
        }
        const w = Math.round(dims.width)
        const h = Math.round(dims.height)
        if (w <= 0 || h <= 0) return
        const end = parserRef.endIndex
        if (end >= 0 && end < html.length && html[end] === '>') {
          const insertAt = html[end - 1] === '/' ? end - 1 : end
          s.appendLeft(insertAt, ` width="${w}" height="${h}"`)
        }
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true, decodeEntities: false },
  )
  parser.end(html)

  const rewrittenHtml = s.toString()
  return {
    html: rewrittenHtml,
    excerpt: extractExcerptFromHtml(rewrittenHtml, frontmatter),
    usedFiles: [...new Set(usedFiles)],
  }
}
