import { checkSfc, type CompileDiagnostic } from '@vue-static-template/core'
import type { AST, Rule } from 'eslint'

function toSourceLocation(source: string, diag: CompileDiagnostic): AST.SourceLocation {
  const lines = source.split(/\r?\n/)
  const maxLine = Math.max(1, lines.length)
  const line = Math.min(maxLine, Math.max(1, diag.line ?? 1))
  const lineLength = lines[line - 1]?.length ?? 0
  const startColumn = Math.min(lineLength, Math.max(0, (diag.column ?? 1) - 1))
  const endColumn = startColumn < lineLength ? startColumn + 1 : startColumn

  return {
    start: { line, column: startColumn },
    end: { line, column: endColumn },
  }
}

function formatMessage(diag: CompileDiagnostic): string {
  const hint = diag.hint ? ` — Hint: ${diag.hint}` : ''
  return `[${diag.code}] ${diag.message}${hint}`
}

export const validSfcRule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Validate .vue single-file components directly with @vue-static-template/core checkSfc().',
      recommended: true,
      url: 'https://bosens-china.github.io/Vue-static-template/docs/syntax.html',
    },
    schema: [],
    messages: {
      diagnostic: '{{message}}',
    },
  },
  create(context) {
    const filename = context.filename ?? ''
    if (!filename.toLowerCase().endsWith('.vue')) {
      return {}
    }

    return {
      Program() {
        const source = context.sourceCode.text
        const result = checkSfc(source, { filename })
        const diagnostics = [...result.errors, ...result.warnings]

        for (const diag of diagnostics) {
          context.report({
            loc: toSourceLocation(source, diag),
            messageId: 'diagnostic',
            data: { message: formatMessage(diag) },
          })
        }
      },
    }
  },
}
