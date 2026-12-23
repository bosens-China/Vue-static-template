import { walk, type Node as EstreeNode } from 'estree-walker'
import type { Expression, Node } from 'oxc-parser'
import {
  extractOxcModuleMetadata,
  getCompilerRuntime,
  type CompilerRuntime,
  type FormatParser,
  type JsExpressionParseResult,
  type ModuleMetadataResult,
  type OxcModuleRecord,
  type ScannedStaticImport,
  type ScriptSyntaxError,
  type StaticModuleSource,
} from '../../runtime/adapter.js'

export { extractOxcModuleMetadata, type OxcModuleRecord }

const MAX_CACHE_ENTRIES = 4096
const MAX_CACHE_KEY_LENGTH = 65536

type ExprParseCacheEntry =
  | { ok: true; value: JsExpressionParseResult }
  | { ok: false; errorMessage: string }

interface BoundedRuntimeCache {
  exprParse: Map<string, ExprParseCacheEntry>
  freeIds: Map<string, readonly string[]>
  tsStrip: Map<string, string>
  formatOutput: Map<string, string>
  validJsScripts: Set<string>
}

const runtimeCaches = new WeakMap<CompilerRuntime, BoundedRuntimeCache>()

function getRuntimeCache(runtime: CompilerRuntime): BoundedRuntimeCache {
  let cache = runtimeCaches.get(runtime)
  if (!cache) {
    cache = {
      exprParse: new Map(),
      freeIds: new Map(),
      tsStrip: new Map(),
      formatOutput: new Map(),
      validJsScripts: new Set(),
    }
    runtimeCaches.set(runtime, cache)
  }
  return cache
}

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.size >= MAX_CACHE_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next()
    if (!oldest.done) map.delete(oldest.value)
  }
  map.set(key, value)
}

function addBoundedSet(set: Set<string>, value: string): void {
  if (set.size >= MAX_CACHE_ENTRIES && !set.has(value)) {
    const oldest = set.values().next()
    if (!oldest.done) set.delete(oldest.value)
  }
  set.add(value)
}

export function parseJsExpressionCached(
  code: string,
  runtime: CompilerRuntime = getCompilerRuntime(),
): JsExpressionParseResult {
  if (code.length > MAX_CACHE_KEY_LENGTH) {
    return runtime.parseJsExpression(code)
  }
  const cache = getRuntimeCache(runtime)
  const hit = cache.exprParse.get(code)
  if (hit) {
    if (hit.ok) return hit.value
    throw new Error(hit.errorMessage)
  }
  try {
    const value = runtime.parseJsExpression(code)
    setBoundedMap(cache.exprParse, code, { ok: true, value })
    return value
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err)
    setBoundedMap(cache.exprParse, code, { ok: false, errorMessage })
    throw err
  }
}

export function getOrComputeFreeIdentifiersCached(
  exprCode: string,
  compute: (expr: Expression) => Iterable<string>,
  runtime: CompilerRuntime = getCompilerRuntime(),
): Set<string> {
  const canCache = exprCode.length <= MAX_CACHE_KEY_LENGTH
  const cache = canCache ? getRuntimeCache(runtime) : null
  if (cache) {
    const hit = cache.freeIds.get(exprCode)
    if (hit !== undefined) return new Set(hit)
  }

  let ids: string[]
  try {
    const { expr } = parseJsExpressionCached(exprCode, runtime)
    ids = [...compute(expr)]
  } catch {
    ids = []
  }

  if (cache) {
    setBoundedMap(cache.freeIds, exprCode, ids)
  }
  return new Set(ids)
}

export function stripTypeScriptCached(
  code: string,
  filename = 'component.ts',
  runtime: CompilerRuntime = getCompilerRuntime(),
): string {
  if (code.length > MAX_CACHE_KEY_LENGTH) {
    return runtime.stripTypeScript(code, filename)
  }
  const cache = getRuntimeCache(runtime)
  const key = `${filename}\0${code}`
  const hit = cache.tsStrip.get(key)
  if (hit !== undefined) return hit
  const stripped = runtime.stripTypeScript(code, filename)
  setBoundedMap(cache.tsStrip, key, stripped)
  return stripped
}

export async function formatCodeCached(
  code: string,
  parser: FormatParser,
  runtime: CompilerRuntime = getCompilerRuntime(),
): Promise<string> {
  if (code.length > MAX_CACHE_KEY_LENGTH) {
    return runtime.formatCode(code, parser)
  }
  const cache = getRuntimeCache(runtime)
  const key = `${parser}\0${code}`
  const hit = cache.formatOutput.get(key)
  if (hit !== undefined) return hit
  const formatted = await runtime.formatCode(code, parser)
  setBoundedMap(cache.formatOutput, key, formatted)
  return formatted
}

export function checkScriptSyntaxCached(
  code: string,
  enableJsx = false,
  runtime: CompilerRuntime = getCompilerRuntime(),
): ScriptSyntaxError | null {
  const canCacheValid = !enableJsx && code.length <= MAX_CACHE_KEY_LENGTH
  const cache = canCacheValid ? getRuntimeCache(runtime) : null
  if (cache?.validJsScripts.has(code)) {
    return null
  }
  const error = runtime.checkScriptSyntax
    ? runtime.checkScriptSyntax(code, enableJsx)
    : runtime.parseScriptAst(code, enableJsx).error
  if (!error && cache) {
    addBoundedSet(cache.validJsScripts, code)
  }
  return error
}

function scanModuleMetadataFromAst(code: string, runtime: CompilerRuntime): ModuleMetadataResult {
  const parsed = runtime.parseScriptAst(code, false)
  if (parsed.error) {
    return {
      hasError: true,
      error: parsed.error,
      hasImportMeta: false,
      importMetas: [],
      sources: [],
      imports: [],
    }
  }

  const sourceByStart = new Map<number, StaticModuleSource>()
  const imports: ScannedStaticImport[] = []

  for (const stmt of parsed.program.body) {
    if (stmt.type === 'ImportDeclaration') {
      const src = stmt.source
      if (!sourceByStart.has(src.start)) {
        sourceByStart.set(src.start, { value: src.value, start: src.start, end: src.end })
      }
      const isDeclTypeOnly = stmt.importKind === 'type'
      if (stmt.specifiers.length === 0) {
        imports.push({
          source: src.value,
          start: stmt.start,
          end: stmt.end,
          sourceStart: src.start,
          sourceEnd: src.end,
          isTypeOnly: isDeclTypeOnly,
          isSideEffectOnly: !isDeclTypeOnly,
          hasDefault: false,
          hasNamespace: false,
          named: [],
        })
        continue
      }

      let hasDefault = false
      let hasNamespace = false
      let hasRuntimeEntry = false
      const named: string[] = []
      if (!isDeclTypeOnly) {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportDefaultSpecifier') {
            hasDefault = true
            hasRuntimeEntry = true
          } else if (spec.type === 'ImportNamespaceSpecifier') {
            hasNamespace = true
            hasRuntimeEntry = true
          } else if (spec.type === 'ImportSpecifier') {
            if (spec.importKind === 'type') continue
            hasRuntimeEntry = true
            const importedName =
              spec.imported.type === 'Identifier' ? spec.imported.name : String(spec.imported.value)
            named.push(importedName)
          }
        }
      }

      imports.push({
        source: src.value,
        start: stmt.start,
        end: stmt.end,
        sourceStart: src.start,
        sourceEnd: src.end,
        isTypeOnly: isDeclTypeOnly || !hasRuntimeEntry,
        isSideEffectOnly: false,
        hasDefault,
        hasNamespace,
        named,
      })
    } else if (
      stmt.type === 'ExportNamedDeclaration' &&
      stmt.source &&
      stmt.exportKind !== 'type' &&
      (stmt.specifiers.length === 0 || stmt.specifiers.some((spec) => spec.exportKind !== 'type'))
    ) {
      const src = stmt.source
      if (!sourceByStart.has(src.start)) {
        sourceByStart.set(src.start, { value: src.value, start: src.start, end: src.end })
      }
    } else if (stmt.type === 'ExportAllDeclaration' && stmt.exportKind !== 'type') {
      const src = stmt.source
      if (!sourceByStart.has(src.start)) {
        sourceByStart.set(src.start, { value: src.value, start: src.start, end: src.end })
      }
    }
  }

  const AST_TYPE_ONLY_KEYS = new Set(
    'typeAnnotation typeParameters typeArguments superTypeParameters superTypeArguments returnType implements'.split(
      ' ',
    ),
  )
  const importMetas: Array<{ start: number; end: number }> = []
  walk(parsed.program as unknown as EstreeNode, {
    enter(cur, _parent, prop) {
      if (typeof prop === 'string' && AST_TYPE_ONLY_KEYS.has(prop)) {
        this.skip()
        return
      }
      const node = cur as unknown as Node
      if (
        (node.type === 'ImportDeclaration' && node.importKind === 'type') ||
        (node.type === 'ExportNamedDeclaration' && node.exportKind === 'type') ||
        (node.type === 'ExportAllDeclaration' && node.exportKind === 'type') ||
        (node.type.startsWith('TS') &&
          node.type !== 'TSAsExpression' &&
          node.type !== 'TSSatisfiesExpression' &&
          node.type !== 'TSNonNullExpression' &&
          node.type !== 'TSTypeAssertion' &&
          node.type !== 'TSInstantiationExpression' &&
          node.type !== 'TSParameterProperty' &&
          (node.type !== 'TSEnumDeclaration' || node.declare))
      ) {
        this.skip()
        return
      }
      if (
        node.type === 'ImportExpression' &&
        node.source.type === 'Literal' &&
        typeof node.source.value === 'string' &&
        !sourceByStart.has(node.source.start)
      ) {
        sourceByStart.set(node.source.start, {
          value: node.source.value,
          start: node.source.start,
          end: node.source.end,
        })
      } else if (
        node.type === 'MetaProperty' &&
        node.meta.name === 'import' &&
        node.property.name === 'meta'
      ) {
        importMetas.push({ start: node.start, end: node.end })
      }
    },
  })

  const sources = [...sourceByStart.values()].sort((a, b) => a.start - b.start)
  return {
    hasError: false,
    error: null,
    hasImportMeta: importMetas.length > 0,
    importMetas,
    sources,
    imports,
  }
}

export function scanModuleMetadata(
  code: string,
  runtime: CompilerRuntime = getCompilerRuntime(),
): ModuleMetadataResult {
  if (runtime.scanModuleMetadata) {
    return runtime.scanModuleMetadata(code)
  }
  return scanModuleMetadataFromAst(code, runtime)
}
