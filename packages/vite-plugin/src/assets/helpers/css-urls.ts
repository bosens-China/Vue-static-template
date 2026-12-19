import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { formatCode, type FormatOption, type StaticDataResolver } from '@vue-static-template/core'
import { preprocessCSS, type ResolvedConfig } from 'vite'
import { resolveCssPreprocessFile } from './static-assets.js'

const ES_TARGET_RE = /^es(6|\d{4})$/
const VERSION_DIGIT_RE = /\d/
const textDecoder = new TextDecoder()

interface LightningCssTransformOptions {
  filename: string
  code: Uint8Array
  minify: boolean
  targets?: Record<string, number>
  [key: string]: unknown
}

interface LightningCssModule {
  transform(options: LightningCssTransformOptions): { code: Uint8Array }
}

const LIGHTNING_BROWSER_MAP: Record<string, string | false> = {
  and_chr: 'chrome',
  and_ff: 'firefox',
  android: 'android',
  chrome: 'chrome',
  edge: 'edge',
  firefox: 'firefox',
  ie: 'ie',
  ios: 'ios_saf',
  ios_saf: 'ios_saf',
  node: false,
  opera: 'opera',
  rhino: false,
  safari: 'safari',
}

const ES_TARGET_BROWSERS: Record<number, readonly string[]> = {
  2015: ['chrome49', 'edge13', 'safari10', 'ios10', 'firefox44', 'opera36'],
  2016: ['chrome50', 'edge13', 'safari10', 'ios10', 'firefox43', 'opera37'],
  2017: ['chrome58', 'edge15', 'safari11', 'ios11', 'firefox52', 'opera45'],
  2018: ['chrome63', 'edge79', 'safari12', 'ios12', 'firefox58', 'opera50'],
  2019: ['chrome73', 'edge79', 'safari12.1', 'ios12.1', 'firefox64', 'opera60'],
  2020: ['chrome80', 'edge80', 'safari14.1', 'ios14.5', 'firefox80', 'opera67'],
  2021: ['chrome85', 'edge85', 'safari14.1', 'ios14.5', 'firefox80', 'opera71'],
  2022: ['chrome94', 'edge94', 'safari16.4', 'ios16.4', 'firefox93', 'opera80'],
  2023: ['chrome110', 'edge110', 'safari16.4', 'ios16.4', 'firefox146', 'opera96'],
  2024: ['chrome119', 'edge119', 'safari17.4', 'ios17.4', 'firefox145', 'opera105'],
  2025: ['chrome136', 'edge136', 'safari26.0', 'ios26.0', 'firefox138', 'opera121'],
}

let cachedLightningCss: LightningCssModule | null = null

function loadViteLightningCss(): LightningCssModule {
  if (!cachedLightningCss) {
    const viteRequire = createRequire(import.meta.resolve('vite'))
    cachedLightningCss = viteRequire('lightningcss') as LightningCssModule
  }
  return cachedLightningCss
}

function convertCssTargets(
  cssTarget: ResolvedConfig['build']['cssTarget'],
): Record<string, number> | undefined {
  if (!cssTarget) return undefined
  const rawList = Array.isArray(cssTarget) ? cssTarget : [cssTarget]
  const expanded = rawList.flatMap((entry) => {
    const match = ES_TARGET_RE.exec(entry)
    if (!match) return [entry]
    const year = match[1] === '6' ? 2015 : Number(match[1])
    return ES_TARGET_BROWSERS[year] ?? []
  })

  const targets: Record<string, number> = {}
  for (const entry of expanded) {
    if (entry === 'esnext') continue
    const idx = entry.search(VERSION_DIGIT_RE)
    if (idx < 0) continue
    const browser = LIGHTNING_BROWSER_MAP[entry.slice(0, idx)]
    if (!browser) continue
    const [majorRaw, minorRaw = '0'] = entry.slice(idx).split('.')
    const major = Number.parseInt(majorRaw ?? '', 10)
    const minor = Number.parseInt(minorRaw, 10)
    if (Number.isNaN(major) || Number.isNaN(minor)) continue
    const version = (major << 16) | (minor << 8)
    const prev = targets[browser]
    if (prev === undefined || version < prev) {
      targets[browser] = version
    }
  }
  return Object.keys(targets).length > 0 ? targets : undefined
}

export function minifyCssWithLightning(
  code: string,
  filename: string,
  resolvedConfig: ResolvedConfig,
): string {
  const lightningCss = loadViteLightningCss()
  const userLightningOpts: Record<string, unknown> =
    typeof resolvedConfig.css.lightningcss === 'object' && resolvedConfig.css.lightningcss !== null
      ? { ...(resolvedConfig.css.lightningcss as Record<string, unknown>) }
      : {}
  const targets = convertCssTargets(resolvedConfig.build.cssTarget)
  const result = lightningCss.transform({
    ...userLightningOpts,
    ...(targets ? { targets } : {}),
    filename,
    code: Buffer.from(code),
    minify: true,
    cssModules: undefined,
    visitor: undefined,
    customAtRules: undefined,
  })
  const minified = textDecoder.decode(result.code)
  return minified.length > 0 ? `${minified}\n` : ''
}

const CSS_URL_RE = /url\(\s*(?:'([^']+)'|"([^"]+)"|([^)'"\s]+))\s*\)/g
const EXTERNAL_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/|var\()/i
const POSTCSS_CONFIG_FILES = [
  'postcss.config.js',
  'postcss.config.cjs',
  'postcss.config.mjs',
  'postcss.config.ts',
  '.postcssrc',
  '.postcssrc.json',
  '.postcssrc.js',
  '.postcssrc.cjs',
  '.postcssrc.mjs',
]

export interface CssUrlRewriteContext {
  outputFileName: string
  fallbackSourceFile: string
  isDev: boolean
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
}

function splitUrlSuffix(rawUrl: string): { cleanPath: string; suffix: string } {
  const match = /[?#]/.exec(rawUrl)
  if (!match) return { cleanPath: rawUrl, suffix: '' }
  return {
    cleanPath: rawUrl.slice(0, match.index),
    suffix: rawUrl.slice(match.index),
  }
}

function rewriteSingleCssUrl(
  rawUrl: string,
  declFile: string,
  ctx: CssUrlRewriteContext,
): string | null {
  if (!ctx.resolveAssetUrl) return null
  const trimmed = rawUrl.trim()
  if (!trimmed || EXTERNAL_URL_RE.test(trimmed)) return null

  const { cleanPath, suffix } = splitUrlSuffix(trimmed)
  if (!cleanPath) return null

  const absAsset = path.resolve(path.dirname(declFile), cleanPath)
  if (!fs.existsSync(absAsset) || !fs.statSync(absAsset).isFile()) {
    return null
  }

  const resolved = ctx.resolveAssetUrl(absAsset, { rootPrefix: '', mode: 'asset' })
  if (resolved.startsWith('data:')) {
    return resolved
  }

  if (ctx.isDev) {
    return `${resolved}${suffix}`
  }

  const cleanResolved = resolved.replace(/^\.?\//, '')
  const cssDir = path.posix.dirname(ctx.outputFileName.replace(/\\/g, '/'))
  const rel = path.posix.relative(cssDir, cleanResolved)
  const relHref = rel.startsWith('.') ? rel : `./${rel}`
  return `${relHref}${suffix}`
}

function rewriteCssUrlsInText(text: string, declFile: string, ctx: CssUrlRewriteContext): string {
  if (!text.includes('url(')) return text
  return text.replace(CSS_URL_RE, (full, single?: string, dbl?: string, bare?: string): string => {
    const raw = single ?? dbl ?? bare ?? ''
    const rewritten = rewriteSingleCssUrl(raw, declFile, ctx)
    if (!rewritten) return full
    return `url(${JSON.stringify(rewritten)})`
  })
}

function hasExternalPostcssConfig(root: string): boolean {
  return POSTCSS_CONFIG_FILES.some((name) => fs.existsSync(path.join(root, name)))
}

function buildUrlRewritePostcssPlugin(ctx: CssUrlRewriteContext): {
  postcssPlugin: string
  Declaration(decl: { value: string; source?: { input?: { file?: string } } }): void
} {
  return {
    postcssPlugin: 'vue-static-rewrite-css-urls',
    Declaration(decl) {
      if (!decl.value.includes('url(')) return
      const declFile = decl.source?.input?.file || ctx.fallbackSourceFile
      decl.value = rewriteCssUrlsInText(decl.value, declFile, ctx)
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
    (typeof existingPostcss === 'object' ||
      (existingPostcss === undefined && !hasExternalPostcssConfig(resolvedConfig.root)))

  let effectiveConfig = resolvedConfig
  if (canInjectPlugin) {
    const plugin = buildUrlRewritePostcssPlugin(ctx)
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
          plugins: [...prevPlugins, plugin],
        },
      },
    }
  }

  const processed = await preprocessCSS(code, absFile, effectiveConfig)
  const finalCode =
    !canInjectPlugin && ctx.resolveAssetUrl
      ? rewriteCssUrlsInText(processed.code, ctx.fallbackSourceFile, ctx)
      : processed.code
  return {
    code: finalCode,
    deps: processed.deps ? Array.from(processed.deps) : [],
  }
}

export async function processCssWithPostcss(
  code: string,
  fileName: string,
  resolvedConfig: ResolvedConfig,
  format: FormatOption,
  sourceFile?: string,
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl'],
): Promise<string> {
  if (code.trim().length === 0) return ''
  const absFile = resolveCssPreprocessFile(resolvedConfig.root, fileName, sourceFile)
  const processed = await preprocessCssWithUrlRewrite(code, absFile, resolvedConfig, {
    outputFileName: fileName,
    fallbackSourceFile: absFile,
    isDev: resolvedConfig.command === 'serve',
    resolveAssetUrl,
  })
  if (resolvedConfig.command === 'build' && resolvedConfig.build.cssMinify !== false) {
    return minifyCssWithLightning(processed.code, absFile, resolvedConfig)
  }
  return formatCode(processed.code, 'css', format)
}
