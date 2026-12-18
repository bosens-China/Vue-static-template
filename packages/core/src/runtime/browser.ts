import { babelParse } from '@vue/compiler-sfc'
import { walk, type Node as EstreeNode } from 'estree-walker'
import type { Expression, Program } from 'oxc-parser'
import type { CompilerRuntime, JsExpressionParseResult, ScriptParseResult } from './adapter.js'
import { formatCodeLight } from './light-format.js'
import { stripTypeScriptBrowser } from './ts-strip.js'

interface MutableAstNode {
  type: string
  typeParameters?: unknown
  typeArguments?: unknown
  [key: string]: unknown
}

function normalizeBabelEstree(root: MutableAstNode): void {
  walk(root as unknown as EstreeNode, {
    enter(cur) {
      const node = cur as unknown as MutableAstNode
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
    },
  })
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
  formatCode: formatCodeLight,
}
