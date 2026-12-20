import { parseSync, type Program } from 'oxc-parser'
import { transformSync as oxcTransformSync } from 'oxc-transform'
import {
  extractOxcModuleMetadata,
  type CompilerRuntime,
  type JsExpressionParseResult,
  type ModuleMetadataResult,
  type ScriptParseResult,
  type ScriptSyntaxError,
} from './adapter.js'
import { formatCodeLight } from './light-format.js'

function createEmptyProgram(): Program {
  return {
    type: 'Program',
    start: 0,
    end: 0,
    body: [],
    sourceType: 'module',
    hashbang: null,
  } as unknown as Program
}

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
      program: createEmptyProgram(),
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
      importMetas: [],
      sources: [],
      imports: [],
    }
  }
  return extractOxcModuleMetadata(code, res.module)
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
