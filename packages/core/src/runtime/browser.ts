import { babelParse } from '@vue/compiler-sfc'
import type { Expression, Program } from 'oxc-parser'
import type { CompilerRuntime, JsExpressionParseResult, ScriptParseResult } from './adapter.js'
import { formatCodeBrowser } from './browser-format.js'
import { stripTypeScriptBrowser } from './ts-strip.js'

interface MutableAstNode {
  type: string
  typeParameters?: unknown
  typeArguments?: unknown
  [key: string]: unknown
}

function isMutableAstNode(value: unknown): value is MutableAstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}

function normalizeBabelEstree(node: MutableAstNode): void {
  if (
    (node.type === 'CallExpression' ||
      node.type === 'NewExpression' ||
      node.type === 'TaggedTemplateExpression' ||
      node.type === 'TSTypeReference' ||
      node.type === 'TSExpressionWithTypeArguments') &&
    node.typeParameters &&
    !node.typeArguments
  ) {
    node.typeArguments = node.typeParameters
    delete node.typeParameters
  }

  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end' || key === 'loc' || key === 'extra') {
      continue
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isMutableAstNode(item)) normalizeBabelEstree(item)
      }
    } else if (isMutableAstNode(value)) {
      normalizeBabelEstree(value)
    }
  }
}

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

function parseScriptAstBrowser(code: string, enableJsx = false): ScriptParseResult {
  const plugins: Array<'typescript' | 'jsx' | 'estree'> = enableJsx
    ? ['typescript', 'jsx', 'estree']
    : ['typescript', 'estree']

  try {
    const file = babelParse(code, {
      sourceType: 'module',
      plugins,
    }) as unknown as { program: MutableAstNode }
    normalizeBabelEstree(file.program)
    return {
      program: file.program as unknown as Program,
      error: null,
    }
  } catch (err) {
    const offset =
      typeof err === 'object' &&
      err !== null &&
      'pos' in err &&
      typeof (err as { pos?: unknown }).pos === 'number'
        ? (err as { pos: number }).pos
        : 0
    return {
      program: createEmptyProgram(),
      error: {
        message: err instanceof Error ? err.message : String(err),
        offset,
      },
    }
  }
}

function parseJsExpressionBrowser(code: string): JsExpressionParseResult {
  const wrapped = `(${code})`
  const file = babelParse(wrapped, {
    sourceType: 'module',
    plugins: ['typescript', 'estree'],
  }) as unknown as { program: MutableAstNode }
  normalizeBabelEstree(file.program)

  const program = file.program as unknown as Program
  const first = program.body[0]
  if (!first || first.type !== 'ExpressionStatement') {
    throw new Error(`Invalid expression: ${code}`)
  }
  return {
    expr: first.expression as Expression,
    offsetShift: 1,
  }
}

export const browserRuntime: CompilerRuntime = {
  parseScriptAst: parseScriptAstBrowser,
  parseJsExpression: parseJsExpressionBrowser,
  stripTypeScript: stripTypeScriptBrowser,
  formatCode: formatCodeBrowser,
}
