import { checkSfc, type CompileDiagnostic } from '@vue-static-template/core'
import type { AST, Rule } from 'eslint'
import { resolveDiagnosticFix } from '../fixers/index.js'
import { buildLineStartOffsets, rangeToLoc } from '../fixers/text-utils.js'

function toFallbackLocation(source: string, diag: CompileDiagnostic): AST.SourceLocation {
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
    fixable: 'code',
    hasSuggestions: true,
    docs: {
      description:
        'Validate .vue single-file components directly with @vue-static-template/core checkSfc(), with safe auto-fixes and Quick Fix suggestions.',
      recommended: true,
      url: 'https://bosens-china.github.io/Vue-static-template/docs/syntax.html',
    },
    schema: [],
    messages: {
      diagnostic: '{{message}}',
      suggestion: '{{desc}}',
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
        if (diagnostics.length === 0) return

        const fixCtx = {
          source,
          filename,
          lineStarts: buildLineStartOffsets(source),
          seenMultiDeclStmts: new Set<string>(),
        }

        for (const diag of diagnostics) {
          const resolved = resolveDiagnosticFix(diag, fixCtx)
          if (resolved?.skip) continue
          const loc = resolved
            ? rangeToLoc(source, resolved.range)
            : toFallbackLocation(source, diag)
          const suggest = resolved?.suggestions?.map((item) => ({
            messageId: 'suggestion' as const,
            data: { desc: item.desc },
            fix(fixer: Rule.RuleFixer) {
              return fixer.replaceTextRange(
                [item.patch.range.start, item.patch.range.end],
                item.patch.replacement,
              )
            },
          }))

          context.report({
            loc,
            messageId: 'diagnostic',
            data: { message: formatMessage(diag) },
            ...(resolved?.fix
              ? {
                  fix(fixer: Rule.RuleFixer) {
                    return fixer.replaceTextRange(
                      [resolved.fix!.range.start, resolved.fix!.range.end],
                      resolved.fix!.replacement,
                    )
                  },
                }
              : {}),
            ...(suggest && suggest.length > 0 ? { suggest } : {}),
          })
        }
      },
    }
  },
}
