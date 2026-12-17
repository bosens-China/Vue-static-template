import { parseSync } from 'oxc-parser'
import { transform as oxcTransform } from 'oxc-transform'
import prettier from 'prettier'
import type {
  CompilerRuntime,
  FormatParser,
  JsExpressionParseResult,
  ScriptParseResult,
} from './adapter.js'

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
  return oxcTransform(filename, code, {
    typescript: { onlyRemoveTypeImports: true },
  }).code.trim()
}

async function formatCodeNode(code: string, parser: FormatParser): Promise<string> {
  const trimmed = code.trim()
  if (!trimmed) {
    return ''
  }

  return prettier.format(trimmed, {
    parser,
    semi: false,
    singleQuote: true,
    tabWidth: 2,
    printWidth: 100,
    trailingComma: 'es5',
    htmlWhitespaceSensitivity: 'ignore',
  })
}

export const nodeRuntime: CompilerRuntime = {
  parseScriptAst: parseScriptAstNode,
  parseJsExpression: parseJsExpressionNode,
  stripTypeScript: stripTypeScriptNode,
  formatCode: formatCodeNode,
}
