import { createRequire } from 'node:module'
import type { ResolvedConfig } from 'vite'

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
    if (prev === undefined || version < prev) targets[browser] = version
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
