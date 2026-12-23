import { enrichCompileDiagnostic } from '../../diagnostics/index.js'
import type { CompileDiagnostic } from '../../types.js'
import { offsetToLineCol } from '../../utils/ast.js'
import type { ParsedSfc } from '../parse.js'
import { findClosestName } from './constants.js'
import { extractScriptCheckInfo, type ScriptCheckInfo } from './script-info.js'
import { checkTemplateAgainstScript } from './template-checks.js'

export interface CheckSfcBidirectionalOptions {
  skipScriptDependentChecks?: boolean
  onError: (diag: CompileDiagnostic) => void
  onWarning: (diag: CompileDiagnostic) => void
}

function hasRefOutsideStmt(refStmts: ReadonlySet<number> | undefined, ownStmt: number): boolean {
  if (!refStmts || refStmts.size === 0) return false
  for (const idx of refStmts) {
    if (idx !== ownStmt) return true
  }
  return false
}

function emptyScriptInfo(): ScriptCheckInfo {
  return {
    declaredIdentifiers: new Set(),
    hasUnresolvedPropsType: false,
    vueComponentImports: [],
    availableComponentNames: new Set(),
    usePageVars: new Set(),
    templateRefCalls: [],
    checkableBindings: [],
    scriptRefsByName: new Map(),
  }
}

export function checkSfcBidirectional(sfc: ParsedSfc, options: CheckSfcBidirectionalOptions): void {
  const skipScript = Boolean(options.skipScriptDependentChecks)
  const scriptInfo = skipScript ? emptyScriptInfo() : extractScriptCheckInfo(sfc, options.onError)

  const templateResult = checkTemplateAgainstScript({
    sfc,
    scriptInfo,
    skipScriptDependentChecks: skipScript,
    onError: options.onError,
  })

  if (skipScript || sfc.scriptContent === null) return

  const source = sfc.scriptContent
  const lineOffset = sfc.scriptLineOffset
  const emitWarning = (code: string, message: string, startOffset: number): void => {
    const pos = offsetToLineCol(source, startOffset)
    const diag = enrichCompileDiagnostic(
      {
        code,
        message,
        file: sfc.filePath,
        line: lineOffset + pos.line,
        column: pos.column,
        severity: 'warn',
      },
      sfc.source,
    )
    options.onWarning({ ...diag, severity: 'warn' })
  }

  for (const call of scriptInfo.templateRefCalls) {
    if (!templateResult.templateRefKeys.has(call.refKey)) {
      const closest = findClosestName(call.refKey, templateResult.templateRefKeys)
      const hint = closest ? ` Did you mean \`ref="${closest}"\`?` : ''
      emitWarning(
        'UNMATCHED_TEMPLATE_REF',
        `\`useTemplateRef('${call.refKey}')\` has no matching \`ref="${call.refKey}"\` attribute in \`<template>\`.${hint}`,
        call.start,
      )
    }
  }

  for (const imp of scriptInfo.vueComponentImports) {
    const usedInTemplate =
      templateResult.usedTemplateTags.has(imp.localName) ||
      templateResult.usedTemplateIdentifiers.has(imp.localName)
    const usedInScript = (scriptInfo.scriptRefsByName.get(imp.localName)?.size ?? 0) > 0
    if (!usedInTemplate && !usedInScript) {
      emitWarning(
        'UNUSED_COMPONENT_IMPORT',
        `Imported component \`${imp.localName}\` (\`${imp.specifier}\`) is never used in \`<template>\` or \`<script setup lang="ts">\`.`,
        imp.start,
      )
    }
  }

  for (const binding of scriptInfo.checkableBindings) {
    const usedInTemplate = templateResult.usedTemplateIdentifiers.has(binding.name)
    const usedInScript = hasRefOutsideStmt(
      scriptInfo.scriptRefsByName.get(binding.name),
      binding.stmtIndex,
    )
    if (!usedInTemplate && !usedInScript) {
      emitWarning(
        'UNUSED_SCRIPT_BINDING',
        `Top-level ${binding.kind} \`${binding.name}\` is declared in \`<script setup lang="ts">\` but never used in \`<script>\` or \`<template>\`. Prefix with \`_\` to ignore intentionally unused bindings.`,
        binding.start,
      )
    }
  }
}
