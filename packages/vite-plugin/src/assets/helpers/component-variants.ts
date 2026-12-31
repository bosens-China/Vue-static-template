import path from 'node:path'
import type { CachedPageCompilation } from '../../types.js'
import { DEFAULT_LAYOUT_PATHS } from '../build/layout-paths.js'
import { rewriteStaticModuleSources } from '../post-process.js'
import { viteCompilerRuntime } from './site-session.js'

const COMP_JS_PREFIX = DEFAULT_LAYOUT_PATHS.jsComponentsPrefix

function rewriteCodeWithRemaps(
  code: string,
  origFileName: string,
  newFileName: string,
  remaps: ReadonlyMap<string, string>,
): string {
  if (remaps.size === 0) return code
  const origDir = path.posix.dirname(origFileName)
  const newDir = path.posix.dirname(newFileName)
  return rewriteStaticModuleSources(code, (spec) => {
    if (!spec.startsWith('./') && !spec.startsWith('../')) return null
    const resolved = path.posix.normalize(path.posix.join(origDir, spec))
    const target = remaps.get(resolved)
    if (!target) return null
    const rel = path.posix.relative(newDir, target)
    return rel.startsWith('.') ? rel : `./${rel}`
  })
}

function applyScriptRemaps(
  compiled: CachedPageCompilation,
  remaps: ReadonlyMap<string, string>,
  origBaseByIdx?: ReadonlyMap<number, string>,
): void {
  if (remaps.size === 0) return
  compiled.result.scripts = compiled.result.scripts.map((script, idx) => {
    const fileName = remaps.get(script.fileName) ?? script.fileName
    const code = rewriteCodeWithRemaps(script.code, script.fileName, fileName, remaps)
    const origBase = origBaseByIdx?.get(idx) ?? script.baseFileName
    const baseFileName = origBase && origBase !== fileName ? origBase : undefined
    return {
      fileName,
      code,
      ...(script.sourceFile ? { sourceFile: script.sourceFile } : {}),
      ...(baseFileName ? { baseFileName } : {}),
      ...(script.ownerChains?.length ? { ownerChains: script.ownerChains } : {}),
    }
  })
}

/**
 * Return component script indices sorted in dependency post-order (leaf dependencies first,
 * parent wrapper components after) so variant remaps propagate upward in a single pass.
 */
function orderComponentScriptsLeafFirst(compiled: CachedPageCompilation): number[] {
  const indexByFile = new Map<string, number>()
  const compIndices: number[] = []
  compiled.result.scripts.forEach((s, idx) => {
    if (s.fileName.startsWith(COMP_JS_PREFIX) && s.code.trim().length > 0) {
      indexByFile.set(s.fileName, idx)
      compIndices.push(idx)
    }
  })

  const visited = new Set<number>()
  const ordered: number[] = []

  const visit = (idx: number): void => {
    if (visited.has(idx)) return
    visited.add(idx)
    const script = compiled.result.scripts[idx]!
    const dir = path.posix.dirname(script.fileName)
    for (const { value: specifier } of viteCompilerRuntime.scanModuleMetadata!(script.code)
      .sources) {
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue
      const depFile = path.posix.normalize(path.posix.join(dir, specifier))
      const depIdx = indexByFile.get(depFile)
      if (depIdx !== undefined) visit(depIdx)
    }
    ordered.push(idx)
  }

  for (const idx of compIndices) visit(idx)
  return ordered
}

function allocateVariantFileName(
  baseFileName: string,
  code: string,
  codeByFileName: Map<string, string>,
  variantByBaseAndCode: Map<string, Map<string, string>>,
): string {
  const existing = codeByFileName.get(baseFileName)
  if (existing === undefined) {
    codeByFileName.set(baseFileName, code)
    let variants = variantByBaseAndCode.get(baseFileName)
    if (!variants) {
      variants = new Map()
      variantByBaseAndCode.set(baseFileName, variants)
    }
    variants.set(code, baseFileName)
    return baseFileName
  }
  if (existing === code) {
    return baseFileName
  }

  let variants = variantByBaseAndCode.get(baseFileName)
  if (!variants) {
    variants = new Map([[existing, baseFileName]])
    variantByBaseAndCode.set(baseFileName, variants)
  }
  const matched = variants.get(code)
  if (matched) return matched

  let suffix = 2
  let candidate = baseFileName.replace(/\.js$/, `-${suffix}.js`)
  while (codeByFileName.has(candidate) && codeByFileName.get(candidate) !== code) {
    candidate = baseFileName.replace(/\.js$/, `-${++suffix}.js`)
  }
  codeByFileName.set(candidate, code)
  variants.set(code, candidate)
  return candidate
}

function resolvePageComponentVariants(
  compiled: CachedPageCompilation,
  codeByFileName: Map<string, string>,
  variantByBaseAndCode: Map<string, Map<string, string>>,
): void {
  const origBaseByIdx = new Map<number, string>()
  const ordered = orderComponentScriptsLeafFirst(compiled)
  for (const idx of ordered) {
    const script = compiled.result.scripts[idx]!
    origBaseByIdx.set(idx, script.baseFileName ?? script.fileName)
  }

  const maxPasses = Math.max(2, ordered.length + 1)
  for (let pass = 0; pass < maxPasses; pass++) {
    const remaps = new Map<string, string>()
    for (const idx of ordered) {
      const script = compiled.result.scripts[idx]!
      const origBase = origBaseByIdx.get(idx) ?? script.fileName
      const effectiveCode = rewriteCodeWithRemaps(
        script.code,
        script.fileName,
        script.fileName,
        remaps,
      )
      const assigned = allocateVariantFileName(
        origBase,
        effectiveCode,
        codeByFileName,
        variantByBaseAndCode,
      )
      if (assigned !== script.fileName) {
        remaps.set(script.fileName, assigned)
      }
    }
    if (remaps.size === 0) break
    applyScriptRemaps(compiled, remaps, origBaseByIdx)
  }
}

/**
 * Disambiguate component scripts across pages when static `v-if` pruning causes the same
 * component file (or its parent wrappers) to compile into different JS variants on different pages (DF-02).
 * Identical variants share the clean base name; conflicting variants get deterministic sequential suffixes (`-2.js`, `-3.js`).
 */
export function deduplicateComponentScriptVariants(
  compiledList: readonly CachedPageCompilation[],
): void {
  const codeByFileName = new Map<string, string>()
  const variantByBaseAndCode = new Map<string, Map<string, string>>()

  for (const compiled of compiledList) {
    resolvePageComponentVariants(compiled, codeByFileName, variantByBaseAndCode)
  }
}

/**
 * Disambiguate component scripts incrementally in Vite dev server so visiting a page with
 * one static `v-if` branch never locks the virtual module cache for later pages (DF-02).
 */
export function resolveDevComponentScriptVariants(
  compiled: CachedPageCompilation,
  cachedPages: Iterable<CachedPageCompilation>,
): void {
  const codeByFileName = new Map<string, string>()
  const variantByBaseAndCode = new Map<string, Map<string, string>>()

  for (const entry of cachedPages) {
    if (entry.route.htmlFileName === compiled.route.htmlFileName) continue
    for (const script of entry.result.scripts) {
      if (!script.fileName.startsWith(COMP_JS_PREFIX) || script.code.trim().length === 0) continue
      if (!codeByFileName.has(script.fileName)) {
        codeByFileName.set(script.fileName, script.code)
      }
      const baseName = script.baseFileName ?? script.fileName
      let variants = variantByBaseAndCode.get(baseName)
      if (!variants) {
        variants = new Map()
        variantByBaseAndCode.set(baseName, variants)
      }
      if (!variants.has(script.code)) {
        variants.set(script.code, script.fileName)
      }
    }
  }

  resolvePageComponentVariants(compiled, codeByFileName, variantByBaseAndCode)
}
