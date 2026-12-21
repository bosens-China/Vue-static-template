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

function formatImportBindings(
  bindings: StaticDataImportInfo['bindings'],
  mappedSource: string,
): string | null {
  const parts: string[] = []
  const named: string[] = []

  for (const b of bindings) {
    if (b.importedName === 'default') {
      parts.push(b.localName)
    } else if (b.importedName === '*') {
      parts.push(`* as ${b.localName}`)
    } else if (b.importedName === b.localName) {
      named.push(b.localName)
    } else {
      named.push(`${b.importedName} as ${b.localName}`)
    }
  }
  if (named.length > 0) parts.push(`{ ${named.join(', ')} }`)
  if (parts.length === 0) return null
  const escaped = mappedSource.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  return `import ${parts.join(', ')} from '${escaped}'`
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
  resolveUtilImportPath?: (specifier: string) => string | null
  filePath: string
}): LocalRuntimeImportPlan {
  const {
    analyzed,
    browserReferencedIds,
    runtimePropNames,
    staticScope,
    resolveUtilImportPath,
    filePath,
  } = params

  const utilImportLines: string[] = []
  const importedBindingNames = new Set<string>()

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

    const line = formatImportBindings(runtimeBindings, mapped)
    if (line) {
      utilImportLines.push(line)
      for (const b of runtimeBindings) importedBindingNames.add(b.localName)
    }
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

const COMPOSABLE_NAMING_HINT =
  ' Browser composables returning `ref`/`computed` or reactive handlers must follow the `useXxx` (`/^use[A-Z]/`) naming convention so they run in the browser instead of compile-time static evaluation.'

/**
 * Safely serialize a static variable for browser codegen, refusing to silently emit
 * `undefined` for functions or non-serializable runtime objects.
 */
export function serializeStaticVarOrThrow(name: string, value: unknown, filePath: string): string {
  const hint = !isComposableName(name) ? COMPOSABLE_NAMING_HINT : ''
  if (typeof value === 'function') {
    throw new VueStaticCompileError({
      code: 'NON_SERIALIZABLE_STATIC_VALUE',
      message: `Cannot serialize function \`${name}\` into browser JS. Import runtime functions directly from a local \`.ts\`/\`.js\` module or define them in \`<script setup lang="ts">\`.${hint}`,
      file: filePath,
    })
  }
  const serialized = trySerializeStaticJsValue(value)
  if (serialized === null) {
    const needsHint =
      !isComposableName(name) && (containsRefValue(value) || hasFunctionValue(value))
    throw new VueStaticCompileError({
      code: 'NON_SERIALIZABLE_STATIC_VALUE',
      message: `Static binding \`${name}\` cannot be serialized for browser runtime use.${needsHint ? COMPOSABLE_NAMING_HINT : ''}`,
      file: filePath,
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
    } else if (name in staticScope) {
      staticValueChunks.push(
        `const ${name} = ${serializeStaticVarOrThrow(name, staticScope[name], filePath)}`,
      )
    }
  }
  return { staticValueChunks, propDerivedChunks }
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
