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
