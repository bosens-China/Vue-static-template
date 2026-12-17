import { createRequire } from 'node:module'
import path from 'node:path'
import { formatCode } from '@vue-static-template/core'
import { transformWithEsbuild } from 'vite'
import type { ResolvedConfig } from 'vite'

const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|svg|webp|avif|ico)$/i
const FONT_EXT_RE = /\.(?:woff2?|ttf|otf)$/i

interface PostcssProcessorLike {
  process(css: string, options: { from: string }): Promise<{ css: string }>
}

type PostcssFactoryLike = (plugins: unknown[]) => PostcssProcessorLike

let cachedPostcss: PostcssFactoryLike | null | undefined

function loadPostcss(): PostcssFactoryLike | null {
  if (cachedPostcss !== undefined) {
    return cachedPostcss
  }

  try {
    const selfRequire = createRequire(import.meta.url)
    const viteEntry = selfRequire.resolve('vite')
    const viteRequire = createRequire(viteEntry)
    const mod = viteRequire('postcss') as PostcssFactoryLike | { default?: PostcssFactoryLike }
    cachedPostcss = typeof mod === 'function' ? mod : (mod.default ?? null)
  } catch {
    cachedPostcss = null
  }

  return cachedPostcss
}

function getConfiguredPostcssPlugins(config: ResolvedConfig): unknown[] {
  const postcssOpt = config.css?.postcss
  if (typeof postcssOpt === 'object' && postcssOpt !== null && 'plugins' in postcssOpt) {
    const plugins = postcssOpt.plugins
    if (Array.isArray(plugins) && plugins.length > 0) {
      return plugins
    }
  }
  return []
}

export async function processCssWithPostcss(
  code: string,
  fileName: string,
  resolvedConfig: ResolvedConfig,
  shouldFormat: boolean,
): Promise<string> {
  if (code.trim().length === 0) {
    return ''
  }

  const plugins = getConfiguredPostcssPlugins(resolvedConfig)
  if (plugins.length === 0) {
    return code
  }

  const postcss = loadPostcss()
  if (!postcss) {
    return code
  }

  const from = path.resolve(resolvedConfig.root, fileName)
  const processed = await postcss(plugins).process(code, { from })
  return shouldFormat ? formatCode(processed.css, 'css') : processed.css
}

export async function transformJsToTarget(
  code: string,
  fileName: string,
  target: string,
  shouldFormat: boolean,
): Promise<string> {
  if (code.trim().length === 0) {
    return ''
  }

  if (target.trim().toLowerCase() === 'esnext') {
    return code
  }

  const transformed = await transformWithEsbuild(code, fileName, {
    loader: 'js',
    target,
    format: 'esm',
    minify: false,
    charset: 'utf8',
  })

  return shouldFormat ? formatCode(transformed.code, 'babel') : transformed.code
}

export function resolveLayoutAssetFileName(assetInfo: { names?: string[]; name?: string }): string {
  const firstName = assetInfo.names?.[0] ?? assetInfo.name ?? ''
  if (IMAGE_EXT_RE.test(firstName)) {
    return 'assets/images/[name][extname]'
  }
  if (FONT_EXT_RE.test(firstName)) {
    return 'assets/fonts/[name][extname]'
  }
  return 'assets/[name][extname]'
}

const RELATIVE_IMPORT_RE = /(\b(?:import|export)\s+[\s\S]*?\s+from\s+['"])(\.\.?\/[^'"]+)(['"])/g
const STATIC_RELATIVE_IMPORT_RE =
  /^\s*(?:(?:import|export)\s+(?:(?!\bfrom\b)[^;])*?\s+from\s+|import\s+)['"](\.\.?\/[^'"]+)['"]/gm

export function rebaseRelativeJsImports(
  code: string,
  fromFileName: string,
  toFileName: string,
): string {
  const fromDir = path.posix.dirname(fromFileName)
  const toDir = path.posix.dirname(toFileName)
  if (fromDir === toDir) {
    return code
  }

  return code.replace(
    RELATIVE_IMPORT_RE,
    (_full, prefix: string, specifier: string, suffix: string) => {
      const targetPosix = path.posix.normalize(path.posix.join(fromDir, specifier))
      const rebased = path.posix.relative(toDir, targetPosix)
      const normalized = rebased.startsWith('.') ? rebased : `./${rebased}`
      return `${prefix}${normalized}${suffix}`
    },
  )
}

export function collectTransitiveJsPreloads(
  entryFiles: string[],
  scriptCodeByFile: ReadonlyMap<string, string>,
  vendorFiles: ReadonlySet<string> = new Set(),
): string[] {
  const entrySet = new Set(entryFiles)
  const visited = new Set<string>(entryFiles)
  const preloads: string[] = []
  const queue = [...entryFiles]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue
    const code = scriptCodeByFile.get(current)
    if (!code) continue

    const currentDir = path.posix.dirname(current)
    STATIC_RELATIVE_IMPORT_RE.lastIndex = 0
    let match = STATIC_RELATIVE_IMPORT_RE.exec(code)
    while (match !== null) {
      const specifier = match[1]
      if (specifier) {
        const resolved = path.posix.normalize(path.posix.join(currentDir, specifier))
        const isKnownScript = scriptCodeByFile.has(resolved)
        const isKnownVendor = vendorFiles.has(resolved)
        if ((isKnownScript || isKnownVendor) && !visited.has(resolved)) {
          visited.add(resolved)
          if (!entrySet.has(resolved)) {
            preloads.push(resolved)
          }
          if (isKnownScript) {
            queue.push(resolved)
          }
        }
      }
      match = STATIC_RELATIVE_IMPORT_RE.exec(code)
    }
  }

  return preloads
}
