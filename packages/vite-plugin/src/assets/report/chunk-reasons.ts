import fs from 'node:fs'
import path from 'node:path'
import { FRAMEWORK_MACRO_SOURCES } from '@vue-static-template/core'
import { Parser } from 'htmlparser2'
import { parseSync } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
import { stripVitePreloadHelper } from './audit/vite-preload.js'

export interface VueSourceHints {
  hasRef: boolean
  hasComputed: boolean
  hasWatch: boolean
  hasWatchEffect: boolean
  hasTemplateRef: boolean
  hasVModel: boolean
  frameworkApis: Set<string>
  composables: Set<string>
}

export interface InspectedChunk {
  childCompChunks: string[]
  reasons: string[]
  pullsReactivityRuntime: boolean
  isForwardingOnly: boolean
}

const REACTIVITY_VENDOR_RE = /^assets\/js\/vendor\/reactivity(?:-[^/]+)?\.js$/
const DOM_VENDOR_RE = /^assets\/js\/vendor\/dom(?:-[^/]+)?\.js$/
const JS_SCRIPT_MIME_RE = /^(?:text|application)\/(?:x-)?(?:java|ecma|j|live)script(?:\d\.\d)?$/
const ADD_LISTENER_RE = /\.addEventListener\(\s*['"]([^'"]+)['"]/g
const OWN_CLIENT_STMT_RE =
  /\b(?:console|window|globalThis|fetch|setTimeout|setInterval|requestAnimationFrame)\b|\.addEventListener\(|data-vst-id|createComment\(/

export function isReactivityVendorChunk(fileName: string): boolean {
  return REACTIVITY_VENDOR_RE.test(fileName.replace(/\\/g, '/'))
}

export function isDomVendorChunk(fileName: string): boolean {
  return DOM_VENDOR_RE.test(fileName.replace(/\\/g, '/'))
}

function isComposableIdentifier(name: string): boolean {
  return /^use[A-Z]/.test(name) && name !== 'useId' && name !== 'useTemplateRef'
}

function resolveChunkRelative(importerChunk: string, specifier: string): string | null {
  const clean = specifier.split(/[?#]/)[0] ?? specifier
  if (!clean.startsWith('./') && !clean.startsWith('../')) return null
  return path.posix.normalize(path.posix.join(path.posix.dirname(importerChunk), clean))
}

export function findExecutableHtmlScripts(html: string): string[] {
  const hits: string[] = []
  const parser = new Parser({
    onopentag(name, attribs) {
      if (name !== 'script') return
      const essence = ((attribs.type ?? '').split(';')[0] ?? '').trim().toLowerCase()
      if (essence !== '' && essence !== 'module' && !JS_SCRIPT_MIME_RE.test(essence)) return
      hits.push(attribs.src ? attribs.src : '<inline script>')
    },
  })
  parser.end(html)
  return hits
}

function inspectVueSource(absFile: string, cache: Map<string, VueSourceHints>): VueSourceHints {
  const key = normalizeFsPath(path.resolve(absFile))
  const cached = cache.get(key)
  if (cached) return cached

  const hints: VueSourceHints = {
    hasRef: false,
    hasComputed: false,
    hasWatch: false,
    hasWatchEffect: false,
    hasTemplateRef: false,
    hasVModel: false,
    frameworkApis: new Set(),
    composables: new Set(),
  }
  let raw = ''
  try {
    raw = fs.readFileSync(absFile, 'utf-8')
  } catch {
    cache.set(key, hints)
    return hints
  }

  let depth = 0
  let inScriptSetup = false
  let inTemplate = 0
  const scriptParts: string[] = []
  const parser = new Parser(
    {
      onopentag(name, attribs) {
        depth++
        if (
          depth === 1 &&
          name === 'script' &&
          Object.prototype.hasOwnProperty.call(attribs, 'setup')
        ) {
          inScriptSetup = true
        } else if (name === 'template') {
          inTemplate++
        } else if (inTemplate > 0) {
          for (const attr of Object.keys(attribs)) {
            if (attr === 'v-model' || attr.startsWith('v-model:')) hints.hasVModel = true
          }
        }
      },
      ontext(text) {
        if (inScriptSetup) scriptParts.push(text)
      },
      onclosetag(name) {
        if (depth === 1 && name === 'script') inScriptSetup = false
        else if (name === 'template' && inTemplate > 0) inTemplate--
        depth--
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true },
  )
  parser.end(raw)

  const scriptContent = scriptParts.join('')
  if (scriptContent.trim().length > 0) {
    const parsed = parseSync('script.ts', scriptContent, {
      lang: 'ts',
      sourceType: 'module',
      preserveParens: false,
    })
    if (parsed.errors.length === 0) {
      for (const imp of parsed.module.staticImports) {
        const src = imp.moduleRequest.value
        for (const entry of imp.entries) {
          if (entry.isType) continue
          const imported = entry.importName.name ?? entry.localName.value
          if (FRAMEWORK_MACRO_SOURCES.has(src)) {
            hints.frameworkApis.add(imported)
          } else if (
            isComposableIdentifier(imported) ||
            isComposableIdentifier(entry.localName.value)
          ) {
            hints.composables.add(entry.localName.value)
          }
        }
      }
    }
    hints.hasRef = hints.frameworkApis.has('ref') || /\bref\s*(?:<[^>]*>)?\s*\(/.test(scriptContent)
    hints.hasComputed =
      hints.frameworkApis.has('computed') || /\bcomputed\s*(?:<[^>]*>)?\s*\(/.test(scriptContent)
    hints.hasWatch = hints.frameworkApis.has('watch') || /\bwatch\s*\(/.test(scriptContent)
    hints.hasWatchEffect =
      hints.frameworkApis.has('watchEffect') || /\bwatchEffect\s*\(/.test(scriptContent)
    hints.hasTemplateRef =
      hints.frameworkApis.has('useTemplateRef') ||
      /\buseTemplateRef\s*(?:<[^>]*>)?\s*\(/.test(scriptContent)
  }

  cache.set(key, hints)
  return hints
}

function isComponentChunkFile(fileName: string, componentChunks?: ReadonlySet<string>): boolean {
  return (
    fileName.startsWith('assets/js/components/') ||
    (fileName.startsWith('assets/js/chunks/') && Boolean(componentChunks?.has(fileName)))
  )
}

function collectOwnNonComponentDeps(
  startChunk: string,
  directImports: readonly string[],
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>,
  componentChunks?: ReadonlySet<string>,
): Set<string> {
  const visited = new Set<string>([startChunk])
  const out = new Set<string>()
  const queue = directImports.filter(
    (dep) => !isComponentChunkFile(dep, componentChunks) && !dep.startsWith('assets/js/pages/'),
  )
  while (queue.length > 0) {
    const cur = queue.shift()!
    if (visited.has(cur)) continue
    visited.add(cur)
    out.add(cur)
    for (const next of chunkImportsByFile.get(cur) ?? []) {
      if (!visited.has(next) && !isComponentChunkFile(next, componentChunks)) queue.push(next)
    }
  }
  return out
}

function formatStateLabel(hints: VueSourceHints): string {
  if (hints.hasRef && hints.hasComputed) return '`ref`/`computed`'
  if (hints.hasComputed) return '`computed`'
  return '`ref`'
}

export function inspectEmittedVueChunk(params: {
  chunkFileName: string
  code: string
  absVueFile: string | undefined
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>
  localSourceByChunk: ReadonlyMap<string, string>
  componentChunks?: ReadonlySet<string>
  vueCache: Map<string, VueSourceHints>
}): InspectedChunk {
  const {
    chunkFileName,
    code,
    absVueFile,
    chunkImportsByFile,
    localSourceByChunk,
    componentChunks,
    vueCache,
  } = params
  const parsed = parseSync(chunkFileName, code, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  const hints: VueSourceHints = absVueFile
    ? inspectVueSource(absVueFile, vueCache)
    : {
        hasRef: false,
        hasComputed: false,
        hasWatch: false,
        hasWatchEffect: false,
        hasTemplateRef: false,
        hasVModel: false,
        frameworkApis: new Set(),
        composables: new Set(),
      }

  const scannedDeps: string[] = []
  const importedReactivitySymbols = new Set<string>()
  const composableReasons: string[] = []
  const utilReasons: string[] = []
  const vendorReasons: string[] = []
  let maxImportEnd = 0

  if (parsed.errors.length === 0) {
    for (const imp of parsed.module.staticImports) {
      if (imp.end > maxImportEnd) maxImportEnd = imp.end
      const target = resolveChunkRelative(chunkFileName, imp.moduleRequest.value)
      if (!target) continue
      scannedDeps.push(target)
      const names = imp.entries
        .filter((e) => !e.isType)
        .map((e) => e.importName.name ?? e.localName.value)
      if (
        target.startsWith('assets/js/composables/') ||
        (target.startsWith('assets/js/chunks/') &&
          !isComponentChunkFile(target, componentChunks) &&
          localSourceByChunk.has(target))
      ) {
        const srcLabel = localSourceByChunk.get(target)
        const hookNames = names.filter(isComposableIdentifier)
        const fnNames =
          hookNames.length > 0
            ? hookNames
            : hints.composables.size > 0
              ? [...hints.composables]
              : names
        const fnText = fnNames.length > 0 ? fnNames.map((n) => `\`${n}\``).join(', ') : target
        composableReasons.push(`external composable ${fnText}${srcLabel ? ` (${srcLabel})` : ''}`)
      } else if (isReactivityVendorChunk(target)) {
        for (const n of names) importedReactivitySymbols.add(n)
      } else if (isDomVendorChunk(target)) {
        vendorReasons.push(
          names.includes('reconcileKeyed') ? 'keyed `v-for` runtime' : 'shared DOM helpers',
        )
      } else if (target.startsWith('assets/js/vendor/')) {
        const hookNames = names.filter(isComposableIdentifier)
        if (hookNames.length > 0) {
          composableReasons.push(
            `external composable ${hookNames.map((n) => `\`${n}\``).join(', ')} (${target})`,
          )
        } else {
          vendorReasons.push(`vendor import (${target})`)
        }
      } else if (target.startsWith('assets/js/utils/')) {
        utilReasons.push(`client utility (${localSourceByChunk.get(target) ?? target})`)
      }
    }
  }

  const directDeps = chunkImportsByFile.get(chunkFileName) ?? scannedDeps
  const childCompChunks = directDeps.filter((dep) => isComponentChunkFile(dep, componentChunks))
  const ownNonCompDeps = collectOwnNonComponentDeps(
    chunkFileName,
    directDeps,
    chunkImportsByFile,
    componentChunks,
  )
  const pullsReactivityRuntime = [...ownNonCompDeps].some(isReactivityVendorChunk)

  for (const dep of directDeps) {
    if (dep.startsWith('assets/js/composables/') && composableReasons.length === 0) {
      const srcLabel = localSourceByChunk.get(dep)
      const fnNames = [...hints.composables]
      const fnText = fnNames.length > 0 ? fnNames.map((n) => `\`${n}\``).join(', ') : dep
      composableReasons.push(`external composable ${fnText}${srcLabel ? ` (${srcLabel})` : ''}`)
    }
  }
  if (composableReasons.length === 0 && hints.composables.size > 0) {
    const inlinedSrc = localSourceByChunk.get(chunkFileName)
    if (inlinedSrc) {
      const fnText = [...hints.composables].map((n) => `\`${n}\``).join(', ')
      composableReasons.push(`external composable ${fnText} (${inlinedSrc})`)
    }
  }

  const bodyCode = stripVitePreloadHelper(code, maxImportEnd, parsed)
  const events = new Set<string>()
  for (const match of bodyCode.matchAll(ADD_LISTENER_RE)) {
    if (match[1]) events.add(match[1])
  }

  const reasons: string[] = [...composableReasons]
  if (
    importedReactivitySymbols.has('watchEffect') ||
    (hints.hasWatchEffect && /\bwatchEffect\s*\(/.test(bodyCode))
  ) {
    reasons.push('`watchEffect`')
  }
  if (
    (importedReactivitySymbols.has('watch') && hints.hasWatch) ||
    (hints.hasWatch && !importedReactivitySymbols.has('watch') && /\bwatch\s*\(/.test(bodyCode))
  ) {
    reasons.push('`watch`')
  }
  for (const api of ['shallowRef', 'nextTick', 'isRef', 'unref', 'toValue'] as const) {
    if (importedReactivitySymbols.has(api) && hints.frameworkApis.has(api)) {
      reasons.push(`\`${api}\``)
    }
  }

  if (pullsReactivityRuntime) {
    if (
      (importedReactivitySymbols.has('ref') || importedReactivitySymbols.has('computed')) &&
      (hints.hasRef || hints.hasComputed)
    ) {
      const prefix = reasons.length === 0 ? 'non-erased reactive state' : 'reactive state'
      reasons.push(`${prefix} (${formatStateLabel(hints)})`)
    }
  } else if (
    (hints.hasRef || hints.hasComputed) &&
    (/\blet\s+[A-Za-z_$]/.test(bodyCode) ||
      /\bfunction\s+(?:update|renderIf|renderList)/.test(bodyCode))
  ) {
    reasons.push(`local reactive state (${formatStateLabel(hints)})`)
  }

  if (hints.hasVModel && (events.has('input') || events.has('change'))) {
    reasons.push('`v-model`')
  }
  if (events.size > 0) {
    reasons.push(`event handler (${[...events].map((e) => `\`@${e}\``).join(', ')})`)
  }
  if (hints.hasTemplateRef) {
    reasons.push('`useTemplateRef`')
  }
  reasons.push(...vendorReasons)
  if (reasons.length === 0 && utilReasons.length > 0) {
    reasons.push(...utilReasons)
  }

  const isForwardingOnly =
    reasons.length === 0 &&
    !pullsReactivityRuntime &&
    childCompChunks.length > 0 &&
    !OWN_CLIENT_STMT_RE.test(bodyCode)

  if (!isForwardingOnly && reasons.length === 0) {
    reasons.push(
      pullsReactivityRuntime ? 'shared reactivity runtime binding' : 'client script logic',
    )
  }

  return { childCompChunks, reasons, pullsReactivityRuntime, isForwardingOnly }
}
