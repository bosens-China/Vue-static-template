import { VERSION } from './version.js'

export interface VuePassthroughAst {
  type: 'Program'
  body: []
  sourceType: 'module'
  comments: []
  tokens: []
  range: [number, number]
  loc: {
    start: { line: number; column: number }
    end: { line: number; column: number }
  }
}

export interface ParseForESLintResult {
  ast: VuePassthroughAst
  services: Record<string, never>
  scopeManager: null
  visitorKeys: { Program: [] }
}

export interface VuePassthroughParser {
  meta: {
    name: string
    version: string
  }
  parseForESLint(code: string): ParseForESLintResult
}

/**
 * Lightweight zero-dependency passthrough parser that lets ESLint Flat Config
 * lint `.vue` files using `@vue-static-template/core` diagnostics without
 * requiring `vue-eslint-parser` or `eslint-plugin-vue`.
 */
export const vueParser: VuePassthroughParser = {
  meta: {
    name: '@vue-static-template/eslint-plugin/vue-parser',
    version: VERSION,
  },
  parseForESLint(code: string): ParseForESLintResult {
    const lines = code.split(/\r?\n/)
    const lastLine = lines[lines.length - 1] ?? ''

    return {
      ast: {
        type: 'Program',
        body: [],
        sourceType: 'module',
        comments: [],
        tokens: [],
        range: [0, code.length],
        loc: {
          start: { line: 1, column: 0 },
          end: { line: Math.max(1, lines.length), column: lastLine.length },
        },
      },
      services: {},
      scopeManager: null,
      visitorKeys: { Program: [] },
    }
  },
}
