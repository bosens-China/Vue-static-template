import path from 'node:path'
import { formatCode, type FormatOption, type StaticDataResolver } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { TRANSITIONS_CSS } from '../../html.js'
import type { AssetHashStrategy, CachedPageCompilation } from '../../types.js'
import type { BundleEmitter, OutputBundleItem } from '../build-bundle.js'
import { preprocessCssWithUrlRewrite } from '../helpers/css-urls.js'
import { minifyCssWithLightning } from './lightning.js'
import { resolveCssPreprocessFile } from '../helpers/static-assets.js'
import { applyContentHash } from '../post-process.js'
import { findUnoContext, generateSiteUnoCss } from '../unocss.js'
import { extractTopLevelAtRules } from './at-rules.js'
import { planSiteCssBuckets, type CssBundleBucket } from './buckets.js'
import { buildPageCssSegments, type CssSegment } from './segments.js'

export interface EmitBundledSiteCssParams {
  emitter: BundleEmitter
  bundle: Record<string, OutputBundleItem>
  resolvedConfig: ResolvedConfig
  compiledList: readonly CachedPageCompilation[]
  businessScriptsForUno: ReadonlyArray<{ fileName: string; code: string }>
  enableTransitions: boolean
  unoFileName: string
  transitionsFileName: string
  formatOption: FormatOption
  hashStrategy: AssetHashStrategy
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
}

export function resolveBucketOutputFileName(
  bucket: CssBundleBucket,
  source: string,
  hashStrategy: AssetHashStrategy,
): string {
  const shouldHash =
    bucket.kind === 'common' || bucket.kind === 'style'
      ? hashStrategy !== 'none'
      : hashStrategy === 'all'
  if (!shouldHash) return bucket.logicalFileName
  const hashBase = bucket.disambiguationBase ?? bucket.logicalFileName
  return applyContentHash(hashBase, source)
}

function allocateNonCollidingAssetName(
  candidate: string,
  source: string,
  bundle: Record<string, OutputBundleItem>,
  emittedSources: Map<string, string>,
): { fileName: string; alreadyEmitted: boolean } {
  const existingSource = emittedSources.get(candidate)
  if (existingSource === source) {
    return { fileName: candidate, alreadyEmitted: true }
  }
  if (!(candidate in bundle) && !emittedSources.has(candidate)) {
    return { fileName: candidate, alreadyEmitted: false }
  }

  const ext = path.posix.extname(candidate)
  const stem = ext ? candidate.slice(0, -ext.length) : candidate
  let suffix = 2
  while (true) {
    const next = `${stem}-${suffix++}${ext}`
    if (emittedSources.get(next) === source) {
      return { fileName: next, alreadyEmitted: true }
    }
    if (!(next in bundle) && !emittedSources.has(next)) {
      return { fileName: next, alreadyEmitted: false }
    }
  }
}

async function renderCssBucket(params: {
  bucket: CssBundleBucket
  resolvedConfig: ResolvedConfig
  formatOption: FormatOption
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
  preprocessCache: Map<string, Promise<string>>
}): Promise<string> {
  const { bucket, resolvedConfig, formatOption, resolveAssetUrl, resolveImport, preprocessCache } =
    params
  const cssDir = path.posix.dirname(bucket.logicalFileName.replace(/\\/g, '/'))

  const preprocessSegment = (seg: CssSegment): Promise<string> => {
    const cacheKey = `${seg.id}@@${cssDir}`
    let pending = preprocessCache.get(cacheKey)
    if (!pending) {
      const absFile = resolveCssPreprocessFile(
        resolvedConfig.root,
        seg.preprocessFileName,
        seg.sourceFile,
      )
      pending = preprocessCssWithUrlRewrite(seg.rawCode, absFile, resolvedConfig, {
        outputFileName: bucket.logicalFileName,
        fallbackSourceFile: absFile,
        isDev: false,
        resolveAssetUrl,
        resolveImport,
      }).then((res) => res.code)
      preprocessCache.set(cacheKey, pending)
    }
    return pending
  }

  const processedCodes = await Promise.all(bucket.segments.map((seg) => preprocessSegment(seg)))
  const hoistedImports: string[] = []
  const seenImports = new Set<string>()
  const cleanedSegments: Array<{ label: string; body: string }> = []

  for (let i = 0; i < bucket.segments.length; i++) {
    const { imports, body } = extractTopLevelAtRules(processedCodes[i]!)
    for (const imp of imports) {
      if (!seenImports.has(imp)) {
        seenImports.add(imp)
        hoistedImports.push(imp)
      }
    }
    if (body.trim().length > 0) {
      cleanedSegments.push({ label: bucket.segments[i]!.label, body })
    }
  }

  if (hoistedImports.length === 0 && cleanedSegments.length === 0) {
    return ''
  }

  if (resolvedConfig.build.cssMinify !== false) {
    const merged = [...hoistedImports, ...cleanedSegments.map((s) => s.body)].join('\n')
    const absBucketFile = path.resolve(resolvedConfig.root, bucket.logicalFileName)
    return minifyCssWithLightning(merged, absBucketFile, resolvedConfig)
  }

  const formattedBlocks = await Promise.all(
    cleanedSegments.map(async (seg) => {
      const formatted = (await formatCode(seg.body, 'css', formatOption)).trim()
      return formatted.length > 0 ? `/* --- ${seg.label} --- */\n${formatted}` : ''
    }),
  )
  const nonEmptyBlocks = formattedBlocks.filter((b) => b.length > 0)
  const parts: string[] = []
  if (hoistedImports.length > 0) parts.push(hoistedImports.join('\n'))
  if (nonEmptyBlocks.length > 0) parts.push(nonEmptyBlocks.join('\n\n'))
  return parts.length > 0 ? `${parts.join('\n\n')}\n` : ''
}

export async function emitBundledSiteCss(
  params: EmitBundledSiteCssParams,
): Promise<Map<string, string[]>> {
  const {
    emitter,
    bundle,
    resolvedConfig,
    compiledList,
    businessScriptsForUno,
    enableTransitions,
    unoFileName,
    transitionsFileName,
    formatOption,
    hashStrategy,
    resolveAssetUrl,
    resolveImport,
  } = params

  let rawUnoCss: string | null = null
  const unoCtx = findUnoContext(resolvedConfig)
  if (unoCtx) {
    const generated = await generateSiteUnoCss(
      unoCtx,
      compiledList,
      resolvedConfig.root,
      businessScriptsForUno,
    )
    if (generated.trim().length > 0) rawUnoCss = generated
  }

  const pageSegments = buildPageCssSegments({
    compiledList,
    rootDir: resolvedConfig.root,
    rawUnoCss,
    unoFileName,
    rawTransitionsCss: enableTransitions ? TRANSITIONS_CSS : null,
    transitionsFileName,
  })
  const plan = planSiteCssBuckets({
    compiledList,
    pageSegments,
    cssCodeSplit: resolvedConfig.build.cssCodeSplit !== false,
    assetsDir: resolvedConfig.build?.assetsDir,
  })

  const preprocessCache = new Map<string, Promise<string>>()
  const renderedBuckets = await Promise.all(
    plan.buckets.map((bucket) =>
      renderCssBucket({
        bucket,
        resolvedConfig,
        formatOption,
        resolveAssetUrl,
        resolveImport,
        preprocessCache,
      }),
    ),
  )

  const emittedSources = new Map<string, string>()
  const emittedFileByBucketIdx: Array<string | null> = []

  for (let i = 0; i < plan.buckets.length; i++) {
    const source = renderedBuckets[i]!
    if (source.trim().length === 0) {
      emittedFileByBucketIdx.push(null)
      continue
    }
    const candidate = resolveBucketOutputFileName(plan.buckets[i]!, source, hashStrategy)
    const { fileName, alreadyEmitted } = allocateNonCollidingAssetName(
      candidate,
      source,
      bundle,
      emittedSources,
    )
    if (!alreadyEmitted) {
      emittedSources.set(fileName, source)
      emitter.emitFile({ type: 'asset', fileName, source })
    }
    emittedFileByBucketIdx.push(fileName)
  }

  const pageCssFiles = new Map<string, string[]>()
  for (const { route } of compiledList) {
    const indices = plan.pageBucketIndices.get(route.htmlFileName) ?? []
    const files: string[] = []
    for (const idx of indices) {
      const emitted = emittedFileByBucketIdx[idx]
      if (emitted && !files.includes(emitted)) files.push(emitted)
    }
    pageCssFiles.set(route.htmlFileName, files)
  }
  return pageCssFiles
}
