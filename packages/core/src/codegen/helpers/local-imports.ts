import { composableNamingHint, composableNamingMessage } from '../../diagnostics/composable-hint.js'
import type { HoistedInlineImport } from '../../compiler/variants/binding-types.js'
import { formatNarrowedPageLiteral } from '../../compiler/routing/index.js'
import {
  isComposableName,
  type AnalyzedScript,
  type StaticDataImportInfo,
} from '../../sfc/analyze-script.js'
import { VueStaticCompileError } from '../../types.js'
import { containsRefValue, trySerializeStaticJsValue } from '../../utils/eval/serialize.js'

export interface LocalRuntimeImportPlan {
  /** Specifiers (e.g. `../utils/range`) that need to be bundled as browser utils modules */
  utilImportLines: string[]
  /** Local binding names handled via ESM imports (must NOT be JSON-serialized into bodyChunks) */
  importedBindingNames: Set<string>
}

export function isJsonSerializableValue(value: unknown, seen = new Set<unknown>()): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return true
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
  }
  if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    return false
  }
  if (typeof value === 'undefined') {
    return false
  }
  if (typeof value !== 'object') {
    return false
  }
  if (seen.has(value)) return false
  seen.add(value)
  if (Array.isArray(value)) {
    return value.every((item) => isJsonSerializableValue(item, seen))
  }
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    return false
  }
  for (const entry of Object.values(value as Record<string, unknown>)) {
    if (entry !== undefined && !isJsonSerializableValue(entry, seen)) {
      return false
    }
  }
  return true
}

function formatImportLines(
  bindings: StaticDataImportInfo['bindings'],
  mappedSource: string,
): string[] {
  const escaped = mappedSource.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  const lines: string[] = []
  let defaultLocal: string | null = null
  const named: string[] = []
  for (const b of bindings) {
    if (b.importedName === '*') {
      lines.push(`import * as ${b.localName} from '${escaped}'`)
    } else if (b.importedName === 'default') {
      if (defaultLocal === null) defaultLocal = b.localName
      else named.push(`default as ${b.localName}`)
    } else {
      named.push(
        b.importedName === b.localName ? b.localName : `${b.importedName} as ${b.localName}`,
      )
    }
  }
  const clause = [defaultLocal, named.length > 0 ? `{ ${named.join(', ')} }` : null].filter(Boolean)
  if (clause.length > 0) lines.push(`import ${clause.join(', ')} from '${escaped}'`)
  return lines
}

/**
 * Identify non-JSON local imports referenced by browser runtime code whose values are
 * functions or non-serializable runtime objects (DF-01), and emit real ESM imports instead
 * of silently serializing them as `undefined` / `void 0`.
 */
export function resolveRuntimeLocalUtilImports(params: {
  analyzed: AnalyzedScript
  browserReferencedIds: ReadonlySet<string>
  runtimePropNames: ReadonlySet<string>
  staticScope: Record<string, unknown>
  resolveUtilImportPath?: (specifier: string, importerFile?: string) => string | null
  filePath: string
  hoistedInlineImports?: readonly HoistedInlineImport[]
}): LocalRuntimeImportPlan {
  const {
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    staticScope,
    resolveUtilImportPath,
    filePath,
    hoistedInlineImports,
  } = params

  const utilImportLines: string[] = []
  const importedBindingNames = new Set<string>()
  const bindingsByMapped = new Map<string, StaticDataImportInfo['bindings']>()

  const appendMappedBindings = (
    mapped: string,
    bindings: StaticDataImportInfo['bindings'],
  ): void => {
    let list = bindingsByMapped.get(mapped)
    if (!list) {
      list = []
      bindingsByMapped.set(mapped, list)
    }
    for (const b of bindings) {
      if (!list.some((x) => x.importedName === b.importedName && x.localName === b.localName)) {
        list.push(b)
      }
      importedBindingNames.add(b.localName)
    }
  }

  for (const imp of analyzed.staticDataImports) {
    if (imp.assetMode || imp.specifier.endsWith('.json')) continue

    const runtimeBindings: StaticDataImportInfo['bindings'] = []
    for (const b of imp.bindings) {
      if (!browserReferencedIds.has(b.localName) || runtimePropNames.has(b.localName)) {
        continue
      }
      const inScope = b.localName in staticScope
      const val = staticScope[b.localName]
      if (!inScope || typeof val === 'function' || !isJsonSerializableValue(val)) {
        runtimeBindings.push(b)
      }
    }

    if (runtimeBindings.length === 0) continue

    const mapped = resolveUtilImportPath?.(imp.specifier)
    if (!mapped) {
      const names = runtimeBindings.map((b) => b.localName).join(', ')
      throw new VueStaticCompileError({
        code: 'UNRESOLVABLE_RUNTIME_IMPORT',
        message: `Cannot resolve local runtime utility import \`${imp.specifier}\` (bindings: ${names}) for browser output.`,
        file: filePath,
      })
    }
    appendMappedBindings(mapped, runtimeBindings)
  }

  for (const hoisted of hoistedInlineImports ?? []) {
    if (!browserReferencedIds.has(hoisted.localName)) continue
    const mapped = resolveUtilImportPath?.(hoisted.specifier, hoisted.sourceFile)
    if (!mapped) {
      throw new VueStaticCompileError({
        code: 'UNRESOLVABLE_RUNTIME_IMPORT',
        message: `Cannot resolve external runtime import \`${hoisted.specifier}\` (binding: ${hoisted.localName}) hoisted from inlined component ${hoisted.sourceFile}.`,
        file: filePath,
      })
    }
    appendMappedBindings(mapped, [
      { importedName: hoisted.importedName, localName: hoisted.localName },
    ])
  }

  for (const [mapped, bindings] of bindingsByMapped) {
    utilImportLines.push(...formatImportLines(bindings, mapped))
  }

  return { utilImportLines, importedBindingNames }
}

function hasFunctionValue(val: unknown, seen: Set<unknown> = new Set()): boolean {
  if (typeof val === 'function') return true
  if (typeof val !== 'object' || val === null || seen.has(val)) return false
  seen.add(val)
  try {
    if (Array.isArray(val)) return val.some((item) => hasFunctionValue(item, seen))
    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) return false
    return Object.values(val as Record<string, unknown>).some((item) =>
      hasFunctionValue(item, seen),
    )
  } finally {
    seen.delete(val)
  }
}

/**
 * Safely serialize a static variable for browser codegen, refusing to silently emit
 * `undefined` for functions or non-serializable runtime objects.
 */
export function serializeStaticVarOrThrow(name: string, value: unknown, filePath: string): string {
  const needsNamingHelp = !isComposableName(name)
  if (typeof value === 'function') {
    throw new VueStaticCompileError({
      code: 'NON_SERIALIZABLE_STATIC_VALUE',
      message: `Cannot serialize function \`${name}\` into browser JS. Import runtime functions directly from a local \`.ts\`/\`.js\` module or define them in \`<script setup lang="ts">\`.${needsNamingHelp ? composableNamingMessage(name) : ''}`,
      file: filePath,
      ...(needsNamingHelp ? { hint: composableNamingHint(name) } : {}),
    })
  }
  const serialized = trySerializeStaticJsValue(value)
  if (serialized === null) {
    const needsHint = needsNamingHelp && (containsRefValue(value) || hasFunctionValue(value))
    throw new VueStaticCompileError({
      code: 'NON_SERIALIZABLE_STATIC_VALUE',
      message: `Static binding \`${name}\` cannot be serialized for browser runtime use.${needsHint ? composableNamingMessage() : ''}`,
      file: filePath,
      ...(needsHint ? { hint: composableNamingHint() } : {}),
    })
  }
  return serialized
}

export function collectStaticAndPropDerivedChunks(params: {
  analyzed: AnalyzedScript
  browserReferencedIds: ReadonlySet<string>
  runtimePropNames: ReadonlySet<string>
  importedBindingNames: ReadonlySet<string>
  isRoot: boolean
  propDerivedConsts: ReadonlyMap<string, string>
  useSignalPropBox: boolean
  propSignalMap: ReadonlyMap<string, string>
  staticScope: Record<string, unknown>
  filePath: string
  narrowedUsePage?: ReadonlyMap<string, ReadonlySet<string>>
  rootPrefixAliasConsts?: ReadonlySet<string>
  dynamicRootPrefixParam?: string | null
  formatPropDerivedInitExpr: (
    raw: string,
    useBox: boolean,
    sigMap: ReadonlyMap<string, string>,
  ) => string
}): { staticValueChunks: string[]; propDerivedChunks: string[] } {
  const {
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    importedBindingNames,
    isRoot,
    propDerivedConsts,
    useSignalPropBox,
    propSignalMap,
    staticScope,
    filePath,
    formatPropDerivedInitExpr,
  } = params
  const staticVarNames = new Set<string>()
  for (const imp of analyzed.staticDataImports) {
    for (const b of imp.bindings) staticVarNames.add(b.localName)
  }
  for (const c of analyzed.staticConsts) staticVarNames.add(c.name)
  for (const u of analyzed.useIdVars) staticVarNames.add(u.name)
  for (const d of analyzed.usePageDecls) {
    for (const n of d.boundNames) staticVarNames.add(n)
  }

  const staticValueChunks: string[] = []
  const propDerivedChunks: string[] = []
  // Chunks reading the dynamic `rootPrefix` init param must run after the signal prop-box
  // preamble (`const { rootPrefix } = __props`) yet before prop-derived consts that may use them.
  const rootPrefixChunks: string[] = []
  const dynamicRootPrefix = params.dynamicRootPrefixParam ?? null
  for (const name of staticVarNames) {
    if (
      !browserReferencedIds.has(name) ||
      runtimePropNames.has(name) ||
      importedBindingNames.has(name)
    ) {
      continue
    }
    if (!isRoot && propDerivedConsts.has(name)) {
      propDerivedChunks.push(
        `const ${name} = ${formatPropDerivedInitExpr(propDerivedConsts.get(name)!, useSignalPropBox, propSignalMap)}`,
      )
    } else if (dynamicRootPrefix && params.rootPrefixAliasConsts?.has(name)) {
      if (name !== dynamicRootPrefix) {
        rootPrefixChunks.push(`const ${name} = ${dynamicRootPrefix}`)
      }
    } else if (name in staticScope) {
      const accessed = params.narrowedUsePage?.get(name)
      const narrowed = accessed
        ? formatNarrowedPageLiteral(accessed, staticScope[name], dynamicRootPrefix)
        : null
      const chunk = `const ${name} = ${narrowed ?? serializeStaticVarOrThrow(name, staticScope[name], filePath)}`
      const readsRootPrefix = narrowed !== null && dynamicRootPrefix && accessed?.has('rootPrefix')
      if (readsRootPrefix) rootPrefixChunks.push(chunk)
      else staticValueChunks.push(chunk)
    }
  }
  return { staticValueChunks, propDerivedChunks: [...rootPrefixChunks, ...propDerivedChunks] }
}

export function assembleComponentModuleCode(params: {
  isRoot: boolean
  componentPascalName: string
  queryRoot: string
  secondParam: string
  topImports: readonly string[]
  helperLines: readonly string[]
  bodyChunks: readonly string[]
}): string {
  const bodyText = params.bodyChunks.filter(Boolean).join('\n\n')
  const importsText = [...new Set(params.topImports)].join('\n')
  const helpersText = params.helperLines.join('\n\n')
  if (params.isRoot) {
    return [importsText, helpersText, bodyText].filter(Boolean).join('\n\n')
  }
  const indented = bodyText
    .split('\n')
    .map((l) => (l ? `  ${l}` : l))
    .join('\n')
  const fnBlock = `export function init${params.componentPascalName}(${params.queryRoot}${params.secondParam}) {\n  if (!${params.queryRoot}) return\n\n${indented}\n}`
  return [importsText, helpersText, fnBlock].filter(Boolean).join('\n\n')
}

export function appendComponentBodyTail(
  bodyChunks: string[],
  params: {
    queryLines: readonly string[]
    childHandleDecls: readonly string[]
    stateInitLines: readonly string[]
    transformedScript: string
    dynamicFnLines: readonly string[]
    useSignalRuntime: boolean
    signalEffectLines: readonly string[]
    updateFunctions?: ReadonlyArray<{ name: string; lines: readonly string[] }>
    updateInitLines?: readonly string[]
    listenerLines: readonly string[]
    childInitLines: readonly string[]
    childSyncLines: readonly string[]
    returnBlock?: string
  },
): void {
  if (params.queryLines.length > 0) bodyChunks.push(params.queryLines.join('\n'))
  if (params.childHandleDecls.length > 0) bodyChunks.push(params.childHandleDecls.join('\n'))
  if (params.stateInitLines.length > 0) bodyChunks.push(params.stateInitLines.join('\n'))
  if (params.transformedScript) bodyChunks.push(params.transformedScript)
  if (params.dynamicFnLines.length > 0) bodyChunks.push(params.dynamicFnLines.join('\n\n'))
  if (params.useSignalRuntime) {
    if (params.signalEffectLines.length > 0) bodyChunks.push(params.signalEffectLines.join('\n'))
  } else if (params.updateFunctions && params.updateFunctions.length > 0) {
    for (const fn of params.updateFunctions) {
      bodyChunks.push(`function ${fn.name}() {\n${fn.lines.map((l) => `  ${l}`).join('\n')}\n}`)
    }
    if (params.updateInitLines && params.updateInitLines.length > 0) {
      bodyChunks.push(params.updateInitLines.join('\n'))
    }
  }
  if (params.listenerLines.length > 0) bodyChunks.push(params.listenerLines.join('\n'))
  if (params.childInitLines.length > 0) bodyChunks.push(params.childInitLines.join('\n'))
  if (params.childSyncLines.length > 0) bodyChunks.push(params.childSyncLines.join('\n'))
  if (params.returnBlock) bodyChunks.push(params.returnBlock)
}

export function dispatchUserScriptTransform<TCommon extends Record<string, unknown>, TSig, TErase>(
  useSignalRuntime: boolean,
  common: TCommon,
  sigExtra: TSig,
  eraseExtra: TErase,
  runSignal: (args: TCommon & TSig) => string,
  runErased: (args: TCommon & TErase) => string,
): string {
  return useSignalRuntime
    ? runSignal({ ...common, ...sigExtra })
    : runErased({ ...common, ...eraseExtra })
}

export function buildAllTakenNames(
  ...sets: ReadonlyArray<ReadonlySet<string> | Iterable<string>>
): Set<string> {
  const out = new Set<string>()
  for (const s of sets) for (const item of s) out.add(item)
  return out
}

export function assembleAndAssertCode(params: {
  isRoot: boolean
  componentPascalName: string
  queryRoot: string
  secondParam: string
  topImports: readonly string[]
  helperLines: readonly string[]
  bodyChunks: readonly string[]
  usedNpmPackages: readonly string[]
  needsRootPrefix: boolean
  filePath: string
  assertValid: (code: string, filePath: string) => void
}): { code: string; usedNpmPackages: string[]; needsRootPrefix?: boolean } {
  const code = assembleComponentModuleCode(params)
  params.assertValid(code, params.filePath)
  return {
    code,
    usedNpmPackages: [...new Set(params.usedNpmPackages)],
    ...(params.needsRootPrefix ? { needsRootPrefix: true } : {}),
  }
}
