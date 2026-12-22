import type { CompileDiagnostic } from '@vue-static-template/core'
import { detectFrameworkPackage } from './detect-package.js'
import { buildVueImportFix } from './import-fixers.js'
import {
  buildMultiDeclaratorFix,
  buildWatchFlushSuggestions,
  findCallExpressionRange,
  findCssVBindRange,
} from './script-fixers.js'
import {
  buildLegacyDirectiveFix,
  buildRemoveDirectiveSuggestion,
  buildScriptSetupLangFix,
} from './sfc-fixers.js'
import { lineColToOffset, type TextRange } from './text-utils.js'

export interface DiagnosticPatch {
  range: TextRange
  replacement: string
}

export interface DiagnosticSuggestion {
  desc: string
  patch: DiagnosticPatch
}

export interface DiagnosticResolution {
  range: TextRange
  skip?: boolean
  fix?: DiagnosticPatch
  suggestions?: DiagnosticSuggestion[]
}

export interface DiagnosticFixContext {
  source: string
  filename: string
  lineStarts: readonly number[]
  seenMultiDeclStmts: Set<string>
  targetPackage?: string
}

export function resolveDiagnosticFix(
  diag: CompileDiagnostic,
  ctx: DiagnosticFixContext,
): DiagnosticResolution | null {
  if (diag.line === undefined || diag.column === undefined) return null
  const offset = lineColToOffset(ctx.source, diag.line, diag.column, ctx.lineStarts)

  switch (diag.code) {
    case 'UNSUPPORTED_VUE_IMPORT': {
      ctx.targetPackage ??= detectFrameworkPackage(ctx.filename)
      const res = buildVueImportFix(ctx.source, offset, ctx.targetPackage)
      return {
        range: res.range,
        ...(res.replacement !== null
          ? { fix: { range: res.range, replacement: res.replacement } }
          : {}),
      }
    }

    case 'REQUIRE_SCRIPT_SETUP_TS': {
      const res = buildScriptSetupLangFix(ctx.source, offset)
      return {
        range: res.range,
        ...(res.replacement !== null
          ? { fix: { range: res.range, replacement: res.replacement } }
          : {}),
        ...(res.suggest
          ? {
              suggestions: res.suggest.map((s) => ({
                desc: s.desc,
                patch: { range: s.range, replacement: s.replacement },
              })),
            }
          : {}),
      }
    }

    case 'NO_V_BIND_ALIAS':
    case 'NO_V_ON_ALIAS':
    case 'NO_V_SLOT_ALIAS': {
      const res = buildLegacyDirectiveFix(ctx.source, offset, diag.code)
      return {
        range: res.range,
        ...(res.replacement !== null
          ? { fix: { range: res.range, replacement: res.replacement } }
          : {}),
      }
    }

    case 'NO_V_ONCE': {
      const res = buildRemoveDirectiveSuggestion(
        ctx.source,
        offset,
        'Remove redundant `v-once` directive.',
      )
      return {
        range: res.range,
        suggestions: res.suggest?.map((s) => ({
          desc: s.desc,
          patch: { range: s.range, replacement: s.replacement },
        })),
      }
    }

    case 'NO_V_MEMO': {
      const res = buildRemoveDirectiveSuggestion(
        ctx.source,
        offset,
        'Remove redundant `v-memo` directive.',
      )
      return {
        range: res.range,
        suggestions: res.suggest?.map((s) => ({
          desc: s.desc,
          patch: { range: s.range, replacement: s.replacement },
        })),
      }
    }

    case 'NO_MULTI_DECLARATOR_MACRO': {
      const res = buildMultiDeclaratorFix(ctx.source, offset)
      if (ctx.seenMultiDeclStmts.has(res.stmtKey)) {
        return { range: res.range, skip: true }
      }
      ctx.seenMultiDeclStmts.add(res.stmtKey)
      return {
        range: res.range,
        ...(res.replacement !== null
          ? { fix: { range: res.range, replacement: res.replacement } }
          : {}),
      }
    }

    case 'NO_LIFECYCLE_HOOK': {
      const range = findCallExpressionRange(ctx.source, offset)
      return range ? { range } : null
    }

    case 'NO_CSS_V_BIND': {
      const range = findCssVBindRange(ctx.source, offset)
      return range ? { range } : null
    }

    case 'UNSUPPORTED_WATCH_FLUSH': {
      const res = buildWatchFlushSuggestions(ctx.source, offset)
      if (!res) return null
      return {
        range: res.range,
        suggestions: res.suggestions.map((s) => ({
          desc: s.desc,
          patch: { range: s.range, replacement: s.replacement },
        })),
      }
    }

    default:
      return null
  }
}
