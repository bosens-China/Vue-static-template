import fs from 'node:fs'
import path from 'node:path'
import type { StaticAssetResolveMode, StaticDataResolver } from '@vue-static-template/core'
import postcss, { type ChildNode, type Root as PostcssRoot } from 'postcss'
import { preprocessCSS, type ResolvedConfig, searchForWorkspaceRoot } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
import {
  parseCssImportParams,
  readCssQuotedString,
  readCssUrlFunction,
  wrapCssImportConditions,
} from '../css/at-rules.js'

export { minifyCssWithLightning } from '../css/lightning.js'

const EXTERNAL_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/|var\()/i
const POSTCSS_CONFIG_FILES =
  'postcss.config.js,postcss.config.cjs,postcss.config.mjs,postcss.config.ts,postcss.config.cts,postcss.config.mts,.postcssrc,.postcssrc.json,.postcssrc.js,.postcssrc.cjs,.postcssrc.mjs,.postcssrc.ts,.postcssrc.yaml,.postcssrc.yml'.split(
    ',',
  )

export interface CssUrlRewriteContext {
  outputFileName: string
  fallbackSourceFile: string
  isDev: boolean
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
}

function parseAssetUrlRequest(trimmed: string): {
  cleanPath: string
  mode: StaticAssetResolveMode
  emittedSuffix: string
} {
  const hashIdx = trimmed.indexOf('#')
  const beforeHash = hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx)
  const hash = hashIdx === -1 ? '' : trimmed.slice(hashIdx)
  const queryIdx = beforeHash.indexOf('?')
  const cleanPath = queryIdx === -1 ? beforeHash : beforeHash.slice(0, queryIdx)
  const rawQuery = queryIdx === -1 ? null : beforeHash.slice(queryIdx + 1)

  const params = rawQuery ? rawQuery.split('&') : []
  const keys = params.map((p) => p.split('=')[0]?.toLowerCase() ?? '')
  const mode: StaticAssetResolveMode = keys.includes('inline')
    ? 'inline'
    : hash.length > 0 || keys.includes('url')
      ? 'url'
      : 'asset'

  let emittedSuffix = hash
  if (rawQuery === '') {
    emittedSuffix = `?${hash}`
  } else if (rawQuery !== null) {
    const kept = params.filter((p) => {
      const key = p.split('=')[0]?.toLowerCase()
      return key !== 'url' && key !== 'inline'
    })
    emittedSuffix = kept.length > 0 ? `?${kept.join('&')}${hash}` : hash
  }
  return { cleanPath, mode, emittedSuffix }
}

function resolveCssTargetPath(
  specifier: string,
  declFile: string,
  resolveImport?: StaticDataResolver['resolveImport'],
): string | null {
  const viaResolver = resolveImport?.(specifier, declFile) ?? null
  if (viaResolver && fs.existsSync(viaResolver) && fs.statSync(viaResolver).isFile()) {
    return viaResolver
  }
  const fallback = path.resolve(path.dirname(declFile), specifier)
  return fs.existsSync(fallback) && fs.statSync(fallback).isFile() ? fallback : null
}

function rewriteSingleCssUrl(
  rawUrl: string,
  declFile: string,
  ctx: CssUrlRewriteContext,
): string | null {
  if (!ctx.resolveAssetUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed || EXTERNAL_URL_RE.test(trimmed)) return null

  const { cleanPath, mode, emittedSuffix } = parseAssetUrlRequest(trimmed)
  if (!cleanPath) return null

  const absAsset = resolveCssTargetPath(cleanPath, declFile, ctx.resolveImport)
  if (!absAsset) return null

  const resolved = ctx.resolveAssetUrl(absAsset, { rootPrefix: '', mode })
  if (resolved.startsWith('data:')) return resolved
  if (ctx.isDev) return `${resolved}${emittedSuffix}`

  const cleanResolved = resolved.replace(/^\.?\//, '')
  const cssDir = path.posix.dirname(ctx.outputFileName.replace(/\\/g, '/'))
  const rel = path.posix.relative(cssDir, cleanResolved)
  return `${rel.startsWith('.') ? rel : `./${rel}`}${emittedSuffix}`
}

export function rewriteCssUrlsInValue(
  value: string,
  declFile: string,
  ctx: CssUrlRewriteContext,
): string {
  if (!/url\(/i.test(value)) return value
  let out = ''
  let cursor = 0
  let i = 0
  let changed = false

  while (i < value.length) {
    const ch = value[i]!
    if (ch === '\\') {
      i = Math.min(i + 2, value.length)
      continue
    }
    if (ch === '/' && value[i + 1] === '*') {
      const end = value.indexOf('*/', i + 2)
      i = end === -1 ? value.length : end + 2
      continue
    }
    if (ch === '"' || ch === "'") {
      const skipped = readCssQuotedString(value, i)
      i = skipped ? skipped.next : value.length
      continue
    }
    if (
      (ch === 'u' || ch === 'U') &&
      value.slice(i, i + 4).toLowerCase() === 'url(' &&
      (i === 0 || !/[a-zA-Z0-9_-]/.test(value[i - 1]!))
    ) {
      const parsed = readCssUrlFunction(value, i)
      if (parsed) {
        const rewritten = rewriteSingleCssUrl(parsed.url, declFile, ctx)
        if (rewritten) {
          out += `${value.slice(cursor, i)}url(${JSON.stringify(rewritten)})`
          cursor = parsed.end
          changed = true
        }
        i = parsed.end
        continue
      }
    }
    i++
  }

  return changed ? out + value.slice(cursor) : value
}

function expandCssAstWithUrlRewrite(
  code: string,
  currentFile: string,
  ctx: CssUrlRewriteContext,
  visited: ReadonlySet<string>,
  deps: Set<string>,
): PostcssRoot {
  const root = postcss.parse(code, { from: currentFile })
  root.walkDecls((decl) => {
    const declFile = decl.source?.input.file || currentFile
    decl.value = rewriteCssUrlsInValue(decl.value, declFile, ctx)
  })

  root.walkAtRules('import', (atRule) => {
    const parsed = parseCssImportParams(atRule.params)
    if (!parsed || !parsed.url || EXTERNAL_URL_RE.test(parsed.url)) return
    const targetFile = resolveCssTargetPath(parsed.url, currentFile, ctx.resolveImport)
    if (!targetFile) return

    const normTarget = normalizeFsPath(targetFile)
    if (visited.has(normTarget)) {
      atRule.remove()
      return
    }
    deps.add(targetFile)
    const nextVisited = new Set(visited)
    nextVisited.add(normTarget)
    const childRoot = expandCssAstWithUrlRewrite(
      fs.readFileSync(targetFile, 'utf-8'),
      targetFile,
      ctx,
      nextVisited,
      deps,
    )
    const hoisted: ChildNode[] = []
    const bodyNodes: ChildNode[] = []
    for (const child of childRoot.nodes) {
      const cloned = child.clone()
      if (cloned.type === 'atrule' && cloned.name.toLowerCase() === 'charset') continue
      if (cloned.type === 'atrule' && cloned.name.toLowerCase() === 'import') hoisted.push(cloned)
      else bodyNodes.push(cloned)
    }
    atRule.replaceWith(...hoisted, ...wrapCssImportConditions(bodyNodes, parsed.conditions))
  })
  return root
}

function hasExternalPostcssConfig(startDir: string): boolean {
  let dir = path.resolve(startDir)
  const stopDir = path.resolve(searchForWorkspaceRoot(dir))
  while (true) {
    if (POSTCSS_CONFIG_FILES.some((name) => fs.existsSync(path.join(dir, name)))) return true
    const pkgPath = path.join(dir, 'package.json')
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as Record<string, unknown>
        if ('postcss' in pkg && pkg.postcss !== undefined) return true
      } catch {
        // Ignore malformed package.json
      }
    }
    const parent = path.dirname(dir)
    if (dir === stopDir || parent === dir) return false
    dir = parent
  }
}

function buildUrlRewritePostcssPlugin(ctx: CssUrlRewriteContext): {
  postcssPlugin: string
  OnceExit(root: PostcssRoot): void
} {
  return {
    postcssPlugin: 'vue-static-rewrite-css-urls',
    OnceExit(root) {
      root.walkDecls((decl) => {
        const declFile = decl.source?.input.file || ctx.fallbackSourceFile
        decl.value = rewriteCssUrlsInValue(decl.value, declFile, ctx)
      })
    },
  }
}

export async function preprocessCssWithUrlRewrite(
  code: string,
  absFile: string,
  resolvedConfig: ResolvedConfig,
  ctx: CssUrlRewriteContext,
): Promise<{ code: string; deps: string[] }> {
  const existingPostcss = resolvedConfig.css.postcss
  const canInjectPlugin =
    Boolean(ctx.resolveAssetUrl) &&
    resolvedConfig.css.transformer !== 'lightningcss' &&
    (typeof existingPostcss === 'object' ||
      (existingPostcss === undefined && !hasExternalPostcssConfig(resolvedConfig.root)))

  if (!canInjectPlugin && ctx.resolveAssetUrl) {
    const preDeps = new Set<string>()
    const expanded = expandCssAstWithUrlRewrite(
      code,
      absFile,
      ctx,
      new Set([normalizeFsPath(absFile)]),
      preDeps,
    )
    const processed = await preprocessCSS(expanded.toString(), absFile, resolvedConfig)
    for (const dep of processed.deps ?? []) preDeps.add(dep)
    return { code: processed.code, deps: Array.from(preDeps) }
  }

  let effectiveConfig = resolvedConfig
  if (canInjectPlugin) {
    const prevPlugins =
      typeof existingPostcss === 'object' && existingPostcss !== null && existingPostcss.plugins
        ? existingPostcss.plugins
        : []
    effectiveConfig = {
      ...resolvedConfig,
      css: {
        ...resolvedConfig.css,
        postcss: {
          ...(typeof existingPostcss === 'object' && existingPostcss !== null
            ? existingPostcss
            : {}),
          plugins: [...prevPlugins, buildUrlRewritePostcssPlugin(ctx)],
        },
      },
    }
  }

  const processed = await preprocessCSS(code, absFile, effectiveConfig)
  return {
    code: processed.code,
    deps: processed.deps ? Array.from(processed.deps) : [],
  }
}
