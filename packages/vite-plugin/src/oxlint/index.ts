import path from 'node:path'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  enrichCompileDiagnostic,
  scanModuleMetadata,
  type ScannedStaticImport,
} from '@vue-static-template/core'

import {
  isIdentifierShadowed,
  type EstreeLoc,
  type EstreeNode,
  type TextPosition,
} from './scope.js'

const SCRIPT_FILE_RE = /\.[cm]?[jt]s$/i

interface TextRange {
  start: number
  end: number
}

interface OxlintRuleContext {
  filename?: string
  sourceCode: { text: string }
  report(descriptor: {
    loc: { start: TextPosition; end: TextPosition }
    messageId: string
    data?: Record<string, string>
  }): void
}

export interface OxlintRuleModule {
  meta: {
    type: 'problem' | 'suggestion' | 'layout'
    docs: {
      description: string
      recommended?: boolean
      url?: string
    }
    schema: readonly unknown[]
    messages: Record<string, string>
  }
  create(context: OxlintRuleContext): Record<string, ((node?: EstreeNode) => void) | undefined>
}

export interface VueStaticOxlintPlugin {
  meta: {
    name: string
  }
  rules: {
    'no-external-compile-macro': OxlintRuleModule
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function offsetToPosition(source: string, offset: number): TextPosition {
  const clamped = Math.max(0, Math.min(offset, source.length))
  let line = 1
  let lineStart = 0
  for (let i = 0; i < clamped; i++) {
    if (source.charCodeAt(i) === 10) {
      line++
      lineStart = i + 1
    }
  }
  return { line, column: clamped - lineStart }
}

function findImportedSymbolRange(
  source: string,
  imp: ScannedStaticImport,
  symbol: string,
): TextRange {
  const header = source.slice(imp.start, imp.sourceStart)
  const braceStart = header.indexOf('{')
  const searchStart = braceStart >= 0 ? braceStart + 1 : 0
  const searchArea = header.slice(searchStart)
  const pattern = new RegExp(`(?<!['"\\w$])${escapeRegExp(symbol)}(?!['"\\w$])`)
  const match = pattern.exec(searchArea)

  if (match) {
    const start = imp.start + searchStart + match.index
    return { start, end: start + symbol.length }
  }

  const quotedPattern = new RegExp(`(['"])${escapeRegExp(symbol)}\\1`)
  const quotedMatch = quotedPattern.exec(searchArea)
  if (quotedMatch) {
    const start = imp.start + searchStart + quotedMatch.index
    return { start, end: start + quotedMatch[0].length }
  }

  return { start: imp.start, end: Math.min(imp.end, imp.start + 1) }
}

function extractNamespaceLocalName(source: string, imp: ScannedStaticImport): string | null {
  const header = source.slice(imp.start, imp.sourceStart)
  const match = /\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(header)
  return match?.[1] ?? null
}

function isCallCallee(node: EstreeNode): boolean {
  let cur: EstreeNode | undefined = node
  let parent = cur.parent
  while (parent && (parent.type === 'ChainExpression' || parent.type === 'TSNonNullExpression')) {
    cur = parent
    parent = cur.parent
  }
  return parent?.type === 'CallExpression' && parent.callee === cur
}

export const noExternalCompileMacroRule: OxlintRuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow runtime imports of Vue Static Template compile-time-only macros in non-.vue modules and passing href.locale as a value.',
      recommended: true,
      url: 'https://bosens-china.github.io/Vue-static-template/framework/api/reactivity-utilities.html#imports-and-client-types',
    },
    schema: [],
    messages: {
      diagnostic: '{{message}}',
    },
  },
  create(context) {
    const filename = context.filename ?? ''
    const lower = filename.toLowerCase()
    const isVue = lower.endsWith('.vue')
    if (lower.endsWith('.d.ts') || (!isVue && !SCRIPT_FILE_RE.test(filename))) {
      return {}
    }

    const displayFile = filename ? path.basename(filename) : 'module'
    const namespaceImports = new Set<string>()
    let hasFrameworkHrefImport = false

    const reportMacroError = (
      loc: EstreeLoc,
      message: string,
      code: 'EXTERNAL_COMPILE_ONLY_MACRO' | 'INVALID_HREF_USAGE' = 'EXTERNAL_COMPILE_ONLY_MACRO',
    ): void => {
      const enriched = enrichCompileDiagnostic({
        code,
        severity: 'error',
        file: filename || displayFile,
        line: loc.start.line,
        column: loc.start.column + 1,
        message,
      })
      const hint = enriched.hint ? ` — Hint: ${enriched.hint}` : ''
      context.report({
        loc,
        messageId: 'diagnostic',
        data: {
          message: `[${enriched.code}] ${enriched.message}${hint}`,
        },
      })
    }

    return {
      Program() {
        const source = context.sourceCode.text
        const metadata = scanModuleMetadata(source)
        if (metadata.hasError) return

        for (const imp of metadata.imports) {
          if (imp.isTypeOnly || !FRAMEWORK_MACRO_SOURCES.has(imp.source)) continue

          if (imp.named.includes('href')) {
            hasFrameworkHrefImport = true
          }

          if (isVue) continue

          const nsName = extractNamespaceLocalName(source, imp)
          if (nsName) namespaceImports.add(nsName)

          const seen = new Set<string>()
          for (const symbol of imp.named) {
            if (!COMPILE_TIME_ONLY_SYMBOLS.has(symbol) || seen.has(symbol)) continue
            seen.add(symbol)

            const range = findImportedSymbolRange(source, imp, symbol)
            const start = offsetToPosition(source, range.start)
            const end = offsetToPosition(source, range.end)
            reportMacroError(
              { start, end },
              `Compile-time macro \`${symbol}\` cannot be imported at runtime in non-.vue module "${displayFile}".`,
            )
          }
        }
      },
      MemberExpression(node) {
        if (!node?.loc || !node.object || !node.property) return
        const propName = !node.computed
          ? node.property.name
          : node.property.type === 'Literal' && typeof node.property.value === 'string'
            ? node.property.value
            : undefined
        if (!propName) return

        if (
          !isVue &&
          node.object.type === 'Identifier' &&
          node.object.name &&
          namespaceImports.has(node.object.name) &&
          COMPILE_TIME_ONLY_SYMBOLS.has(propName) &&
          !isIdentifierShadowed(node.object, node.object.name)
        ) {
          reportMacroError(
            node.loc,
            `Compile-time macro \`${propName}\` cannot be accessed at runtime via \`${node.object.name}.${propName}\` in non-.vue module "${displayFile}".`,
          )
          return
        }

        if (
          hasFrameworkHrefImport &&
          node.object.type === 'Identifier' &&
          node.object.name === 'href' &&
          propName === 'locale' &&
          !isCallCallee(node) &&
          !isIdentifierShadowed(node.object, 'href')
        ) {
          reportMacroError(
            node.loc,
            `Compile-time macro \`href.locale\` cannot be passed or assigned as a value; call \`href.locale(locale, route, params?)\` directly.`,
            'INVALID_HREF_USAGE',
          )
        }
      },
      VariableDeclarator(node) {
        if (
          !hasFrameworkHrefImport ||
          !node?.loc ||
          node.id?.type !== 'ObjectPattern' ||
          node.init?.type !== 'Identifier' ||
          node.init.name !== 'href' ||
          isIdentifierShadowed(node.init, 'href')
        ) {
          return
        }
        reportMacroError(
          node.loc,
          `Compile-time macro \`href\` cannot be destructured; call \`href(...)\` or \`href.locale(...)\` directly.`,
          'INVALID_HREF_USAGE',
        )
      },
    }
  },
}

export const rules: VueStaticOxlintPlugin['rules'] = {
  'no-external-compile-macro': noExternalCompileMacroRule,
}

const vueStaticOxlintPlugin: VueStaticOxlintPlugin = {
  meta: {
    name: 'vue-static',
  },
  rules,
}

export default vueStaticOxlintPlugin
