import { parseSync } from 'oxc-parser'
import { transformSync as oxcTransformSync } from 'oxc-transform'
import type {
  CompilerRuntime,
  JsExpressionParseResult,
  ModuleMetadataResult,
  ScannedStaticImport,
  ScriptParseResult,
  ScriptSyntaxError,
  StaticModuleSource,
} from './adapter.js'
import { formatCodeLight } from './light-format.js'

const IMPORT_TYPE_PREFIX_RE = /^import\s+type\b/

function parseScriptAstNode(code: string, enableJsx = false): ScriptParseResult {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    const offset = first.labels[0]?.start ?? 0
    return {
      program: res.program,
      error: { message: first.message, offset },
    }
  }
  return { program: res.program, error: null }
}

function checkScriptSyntaxNode(code: string, enableJsx = false): ScriptSyntaxError | null {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return { message: first.message, offset: first.labels[0]?.start ?? 0 }
  }
  return null
}

function scanModuleMetadataNode(code: string): ModuleMetadataResult {
  const res = parseSync('module.ts', code, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return {
      hasError: true,
      error: { message: first.message, offset: first.labels[0]?.start ?? 0 },
      hasImportMeta: false,
      sources: [],
      imports: [],
    }
  }

  const mod = res.module
  const sourceByStart = new Map<number, StaticModuleSource>()
  const imports: ScannedStaticImport[] = []

  for (const imp of mod.staticImports) {
    const req = imp.moduleRequest
    if (!sourceByStart.has(req.start)) {
      sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
    }

    if (imp.entries.length === 0) {
      const hasTypePrefix = IMPORT_TYPE_PREFIX_RE.test(code.slice(imp.start, imp.end).trimStart())
      imports.push({
        source: req.value,
        start: imp.start,
        end: imp.end,
        sourceStart: req.start,
        sourceEnd: req.end,
        isTypeOnly: hasTypePrefix,
        isSideEffectOnly: !hasTypePrefix,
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
    for (const entry of imp.entries) {
      if (entry.isType) continue
      hasRuntimeEntry = true
      if (entry.importName.kind === 'Default') {
        hasDefault = true
      } else if (entry.importName.kind === 'NamespaceObject') {
        hasNamespace = true
      } else if (entry.importName.kind === 'Name') {
        named.push(entry.importName.name ?? entry.localName.value)
      }
    }

    imports.push({
      source: req.value,
      start: imp.start,
      end: imp.end,
      sourceStart: req.start,
      sourceEnd: req.end,
      isTypeOnly: !hasRuntimeEntry,
      isSideEffectOnly: false,
      hasDefault,
      hasNamespace,
      named,
    })
  }

  for (const exp of mod.staticExports) {
    for (const entry of exp.entries) {
      if (entry.isType) continue
      const req = entry.moduleRequest
      if (req && !sourceByStart.has(req.start)) {
        sourceByStart.set(req.start, { value: req.value, start: req.start, end: req.end })
      }
    }
  }

  const sources = [...sourceByStart.values()].sort((a, b) => a.start - b.start)
  return {
    hasError: false,
    error: null,
    hasImportMeta: mod.importMetas.length > 0,
    sources,
    imports,
  }
}

function parseJsExpressionNode(code: string): JsExpressionParseResult {
  const wrapped = `(${code})`
  const res = parseSync('expr.ts', wrapped, {
    lang: 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) {
    throw new Error(res.errors[0]!.message)
  }
  const first = res.program.body[0]
  if (!first || first.type !== 'ExpressionStatement') {
    throw new Error(`Invalid expression: ${code}`)
  }
  return { expr: first.expression, offsetShift: 1 }
}

function stripTypeScriptNode(code: string, filename = 'component.ts'): string {
  const transformed = oxcTransformSync(filename, code, {
    typescript: { onlyRemoveTypeImports: true },
  }).code
  return transformed.replace(/^[ \t]*export\s*\{\s*\}\s*;?[ \t]*$/gm, '').trim()
}

export const nodeRuntime: CompilerRuntime = {
  parseScriptAst: parseScriptAstNode,
  parseJsExpression: parseJsExpressionNode,
  stripTypeScript: stripTypeScriptNode,
  formatCode: formatCodeLight,
  checkScriptSyntax: checkScriptSyntaxNode,
  scanModuleMetadata: scanModuleMetadataNode,
}
