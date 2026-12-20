import {
  extractOxcModuleMetadata,
  nodeRuntime,
  type CompilerRuntime,
  type JsExpressionParseResult,
  type ModuleMetadataResult,
  type ScriptParseResult,
  type ScriptSyntaxError,
} from '@vue-static-template/core'
import { parseSync } from 'vite'

function parseScriptAstVite(code: string, enableJsx = false): ScriptParseResult {
  const filename = enableJsx ? 'script.tsx' : 'script.ts'
  const res = parseSync(filename, code, {
    lang: enableJsx ? 'tsx' : 'ts',
    sourceType: 'module',
    preserveParens: false,
  })
  const program = res.program as unknown as ScriptParseResult['program']
  if (res.errors.length > 0) {
    const first = res.errors[0]!
    return { program, error: { message: first.message, offset: first.labels[0]?.start ?? 0 } }
  }
  return { program, error: null }
}

function checkScriptSyntaxVite(code: string, enableJsx = false): ScriptSyntaxError | null {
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

function scanModuleMetadataVite(code: string): ModuleMetadataResult {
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
      importMetas: [],
      sources: [],
      imports: [],
    }
  }
  return extractOxcModuleMetadata(code, res.module)
}

function parseJsExpressionVite(code: string): JsExpressionParseResult {
  const res = parseSync('expr.ts', `(${code})`, {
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
  return {
    expr: first.expression as unknown as JsExpressionParseResult['expr'],
    offsetShift: 1,
  }
}

/** Singleton Vite 8 native Oxc parser runtime shared across pages for core's runtime-keyed caches. */
export const viteCompilerRuntime: CompilerRuntime = {
  ...nodeRuntime,
  parseScriptAst: parseScriptAstVite,
  parseJsExpression: parseJsExpressionVite,
  checkScriptSyntax: checkScriptSyntaxVite,
  scanModuleMetadata: scanModuleMetadataVite,
}
