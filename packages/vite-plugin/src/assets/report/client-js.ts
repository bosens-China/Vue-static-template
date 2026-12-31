import path from 'node:path'
import type { CompiledAsset, OwnerStackFrame } from '@vue-static-template/core'
import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import { createLayoutAssetPaths, DEFAULT_LAYOUT_PATHS } from '../build/layout-paths.js'
import { getPageEntryScripts } from '../build-bundle.js'
import { collectTransitiveJsPreloads } from '../post-process.js'
import {
  findExecutableHtmlScripts,
  inspectEmittedVueChunk,
  type InspectedChunk,
  type VueSourceHints,
} from './chunk-reasons.js'

export { isDomVendorChunk, isReactivityVendorChunk } from './chunk-reasons.js'

export function hasCompiledPageClientJs(result: {
  html: string
  scripts: ReadonlyArray<{ code: string }>
}): boolean {
  return (
    result.scripts.some((s) => s.code.trim().length > 0) ||
    findExecutableHtmlScripts(result.html).length > 0
  )
}

export interface ComponentJsAttribution {
  componentChain: string[]
  ownerFrames?: OwnerStackFrame[]
  component: string
  chunkFileName: string
  reasons: string[]
  pullsReactivityRuntime: boolean
}

export interface PageClientJsReport {
  htmlFileName: string
  routePath: string
  routePattern?: string
  logicalRoutePath?: string
  pagePrefix: string
  entryVueFile: string
  hasClientJs: boolean
  usesReactivityRuntime: boolean
  entryScripts: string[]
  preloadScripts: string[]
  reactivityChunks: string[]
  totalJsBytes: number
  attributions: ComponentJsAttribution[]
}

export interface SiteClientJsAnalysis {
  pages: PageClientJsReport[]
  staticPageCount: number
  clientJsPageCount: number
  reactivityPageCount: number
}

function toRelPath(root: string, absFile: string): string {
  const rel = path.relative(root, absFile)
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return normalizeFsPath(rel)
  return normalizeFsPath(absFile)
}

function chainFileKeys(chain: readonly OwnerStackFrame[]): string[] {
  return chain.map((f) => normalizeFsPath(path.resolve(f.file)))
}

export function filterLeafOwnerChains(
  chains: readonly (readonly OwnerStackFrame[])[],
): OwnerStackFrame[][] {
  const deduped: OwnerStackFrame[][] = []
  const seen = new Set<string>()
  for (const chain of chains) {
    if (chain.length === 0) continue
    const key = chain
      .map((f) => `${normalizeFsPath(path.resolve(f.file))}:${f.line ?? ''}:${f.column ?? ''}`)
      .join('->')
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(chain.map((f) => ({ ...f })))
  }
  const keyed = deduped.map((c) => ({ chain: c, files: chainFileKeys(c) }))
  return keyed
    .filter(({ files }) => {
      return !keyed.some(
        (other) =>
          other.files.length > files.length && files.every((f, idx) => other.files[idx] === f),
      )
    })
    .map((k) => k.chain)
}

function buildPageOwnerChainsByChunk(
  scripts: readonly CompiledAsset[],
  actualScriptByLogical: ReadonlyMap<string, string>,
): Map<string, OwnerStackFrame[][]> {
  const grouped = new Map<string, OwnerStackFrame[][]>()
  for (const script of scripts) {
    if (!script.ownerChains?.length) continue
    const actual = actualScriptByLogical.get(script.fileName) ?? script.fileName
    const list = grouped.get(actual)
    if (list) list.push(...script.ownerChains)
    else grouped.set(actual, [...script.ownerChains])
  }
  const out = new Map<string, OwnerStackFrame[][]>()
  for (const [chunk, chains] of grouped) {
    out.set(chunk, filterLeafOwnerChains(chains))
  }
  return out
}

function ownerFramesToRelChain(frames: readonly OwnerStackFrame[], root: string): string[] {
  const rels: string[] = []
  for (const frame of frames) {
    const rel = toRelPath(root, frame.file)
    if (rels[rels.length - 1] !== rel) rels.push(rel)
  }
  return rels
}

export function analyzeSiteClientJs(params: {
  compiledList: readonly CachedPageCompilation[]
  sharedBatchScripts: ReadonlyMap<string, string>
  emittedScriptMap: ReadonlyMap<string, string>
  emittedVendorFiles: ReadonlySet<string>
  actualScriptByLogical: ReadonlyMap<string, string>
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>
  localModuleByFile: ReadonlyMap<string, string>
  root: string
  renderedHtmlPages?: ReadonlyArray<{ htmlFileName: string; finalHtml: string }>
  assetsDir?: string
}): SiteClientJsAnalysis {
  const {
    compiledList,
    sharedBatchScripts,
    emittedScriptMap,
    emittedVendorFiles,
    actualScriptByLogical,
    chunkImportsByFile,
    localModuleByFile,
    root,
    assetsDir,
  } = params
  const layout = createLayoutAssetPaths(assetsDir)

  const localSourceByChunk = new Map<string, string>()
  for (const [logical, absSource] of localModuleByFile) {
    const actual = actualScriptByLogical.get(logical) ?? logical
    localSourceByChunk.set(actual, toRelPath(root, absSource))
  }

  const compAbsSourceByChunk = new Map<string, string>()
  const componentChunks = new Set<string>()
  for (const { result } of compiledList) {
    for (const script of result.scripts) {
      if (
        !script.sourceFile ||
        !script.fileName.startsWith(DEFAULT_LAYOUT_PATHS.jsComponentsPrefix)
      )
        continue
      const actual = actualScriptByLogical.get(script.fileName) ?? script.fileName
      compAbsSourceByChunk.set(actual, script.sourceFile)
      componentChunks.add(actual)
    }
  }

  const vueCache = new Map<string, VueSourceHints>()
  const chunkCache = new Map<string, InspectedChunk>()
  const getInspected = (chunkFile: string, absVue: string | undefined): InspectedChunk => {
    const key = `${chunkFile}::${absVue ? normalizeFsPath(absVue) : ''}`
    let res = chunkCache.get(key)
    if (!res) {
      res = inspectEmittedVueChunk({
        chunkFileName: chunkFile,
        code: emittedScriptMap.get(chunkFile) ?? '',
        absVueFile: absVue,
        chunkImportsByFile,
        localSourceByChunk,
        componentChunks,
        vueCache,
        assetsDir,
      })
      chunkCache.set(key, res)
    }
    return res
  }

  const pages: PageClientJsReport[] = compiledList.map(({ route, result }) => {
    const entryVueRel = toRelPath(root, route.entryFile)
    const sharedLogical = sharedBatchScripts.get(route.htmlFileName)
    const logicalEntries = sharedLogical
      ? [sharedLogical]
      : getPageEntryScripts(result.scripts, route.pagePrefix)
    const entryScripts = logicalEntries
      .map((f) => actualScriptByLogical.get(f) ?? f)
      .filter((f) => emittedScriptMap.has(f))
    const preloadScripts = collectTransitiveJsPreloads(
      entryScripts,
      emittedScriptMap,
      emittedVendorFiles,
      chunkImportsByFile,
    )
    const allChunks = [...entryScripts, ...preloadScripts]
    const reactivityChunks = allChunks.filter((f) => layout.isReactivityVendorChunk(f))
    const totalJsBytes = allChunks.reduce(
      (sum, f) => sum + Buffer.byteLength(emittedScriptMap.get(f) ?? '', 'utf-8'),
      0,
    )

    const attributions: ComponentJsAttribution[] = []
    const seenAttrKey = new Set<string>()
    const ownerChainsByChunk = buildPageOwnerChainsByChunk(result.scripts, actualScriptByLogical)

    const pushAttribution = (
      componentChain: string[],
      chunkFile: string,
      component: string,
      inspected: InspectedChunk,
      ownerFrames?: OwnerStackFrame[],
    ): void => {
      const dedupKey = `${componentChain.join('->')}::${chunkFile}`
      if (seenAttrKey.has(dedupKey)) return
      seenAttrKey.add(dedupKey)
      attributions.push({
        componentChain,
        ...(ownerFrames?.length ? { ownerFrames } : {}),
        component,
        chunkFileName: chunkFile,
        reasons: inspected.reasons,
        pullsReactivityRuntime: inspected.pullsReactivityRuntime,
      })
    }

    const walkCompChain = (
      chunkFile: string,
      absVue: string | undefined,
      chainPrefix: string[],
      pathChunks: Set<string>,
    ): void => {
      if (pathChunks.has(chunkFile) || !emittedScriptMap.has(chunkFile)) return
      const nextSet = new Set(pathChunks)
      nextSet.add(chunkFile)
      const vueRel = absVue ? toRelPath(root, absVue) : chunkFile
      const chain =
        chainPrefix[chainPrefix.length - 1] === vueRel ? chainPrefix : [...chainPrefix, vueRel]
      const inspected = getInspected(chunkFile, absVue)

      if (!inspected.isForwardingOnly || inspected.childCompChunks.length === 0) {
        const recorded = ownerChainsByChunk.get(chunkFile)
        if (recorded && recorded.length > 0) {
          for (const frames of recorded) {
            const leafFile = frames[frames.length - 1]?.file
            const leafInspected =
              leafFile && leafFile !== absVue ? getInspected(chunkFile, leafFile) : inspected
            const leafRel = leafFile ? toRelPath(root, leafFile) : vueRel
            pushAttribution(
              ownerFramesToRelChain(frames, root),
              chunkFile,
              leafRel,
              leafInspected,
              frames,
            )
          }
        } else {
          pushAttribution(chain, chunkFile, vueRel, inspected)
        }
      }
      for (const childChunk of inspected.childCompChunks) {
        walkCompChain(childChunk, compAbsSourceByChunk.get(childChunk), chain, nextSet)
      }
    }

    for (const entryChunk of entryScripts) {
      const entryAbs = entryChunk.startsWith(layout.jsComponentsPrefix)
        ? compAbsSourceByChunk.get(entryChunk)
        : route.entryFile
      const initialPrefix =
        entryAbs &&
        normalizeFsPath(path.resolve(entryAbs)) !== normalizeFsPath(path.resolve(route.entryFile))
          ? [entryVueRel]
          : []
      walkCompChain(entryChunk, entryAbs, initialPrefix, new Set())
    }

    if (allChunks.length === 0) {
      const extraScripts = findExecutableHtmlScripts(result.html)
      if (extraScripts.length > 0) {
        attributions.push({
          componentChain: [entryVueRel],
          component: entryVueRel,
          chunkFileName: extraScripts[0]!,
          reasons: ['raw <script> tag in page HTML'],
          pullsReactivityRuntime: false,
        })
      }
    }

    const hasClientJs = allChunks.length > 0 || attributions.length > 0
    return {
      htmlFileName: route.htmlFileName,
      routePath: route.routePath,
      ...(route.routePattern !== undefined ? { routePattern: route.routePattern } : {}),
      ...(route.logicalRoutePath !== undefined ? { logicalRoutePath: route.logicalRoutePath } : {}),
      pagePrefix: route.pagePrefix,
      entryVueFile: entryVueRel,
      hasClientJs,
      usesReactivityRuntime: reactivityChunks.length > 0,
      entryScripts,
      preloadScripts,
      reactivityChunks,
      totalJsBytes,
      attributions,
    }
  })

  return {
    pages,
    staticPageCount: pages.filter((p) => !p.hasClientJs).length,
    clientJsPageCount: pages.filter((p) => p.hasClientJs).length,
    reactivityPageCount: pages.filter((p) => p.usesReactivityRuntime).length,
  }
}
