import type { CallExpression, ImportDeclaration, Node } from 'oxc-parser'
import { isComposableName, type AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../../sfc/parse.js'
import {
  collectBindingNames,
  extractFreeIdentifiers,
  parseJsExpression,
  sliceNodeSource,
  stripTsExpressionForEval,
  unwrapTsExpr,
} from '../../../utils/ast.js'
import { evaluateStaticExpression } from '../../../utils/expr.js'
import type { CompilePageContext } from '../../context.js'
import { unwrapTopLevelBinding, unwrapJsonSerializable } from './guard.js'
import { collectProbeFunctions, isProbeExpression } from './pure.js'

const NODE_MODULES_RE = /(?:^|[/\\])node_modules(?:[/\\]|$)/

interface LocalComposableImportBinding {
  resolvedPath: string
  importedName: string | 'default' | '*'
}

interface ProbeCandidate {
  binding: LocalComposableImportBinding
  propName: string | null
  declId: Node
  callExpr: CallExpression
}

function collectLocalComposableImportMap(
  ctx: CompilePageContext,
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  filePath: string,
): Map<string, LocalComposableImportBinding> {
  const map = new Map<string, LocalComposableImportBinding>()
  if (!ctx.resolver || !sfc.scriptAst) return map

  for (const imp of analyzed.localBrowserImports) {
    const stmt = sfc.scriptAst.body[imp.statementIndex]
    if (!stmt || stmt.type !== 'ImportDeclaration') continue
    const resolvedPath = ctx.resolver.resolveImport(imp.specifier, filePath)
    if (!resolvedPath || NODE_MODULES_RE.test(resolvedPath)) continue
    recordImportBindings(stmt, resolvedPath, map)
  }
  return map
}

function recordImportBindings(
  stmt: ImportDeclaration,
  resolvedPath: string,
  out: Map<string, LocalComposableImportBinding>,
): void {
  for (const spec of stmt.specifiers) {
    if (spec.type === 'ImportSpecifier' && spec.importKind === 'type') continue
    const importedName =
      spec.type === 'ImportDefaultSpecifier'
        ? 'default'
        : spec.type === 'ImportNamespaceSpecifier'
          ? '*'
          : spec.imported.type === 'Identifier'
            ? spec.imported.name
            : spec.imported.value
    out.set(spec.local.name, { resolvedPath, importedName })
  }
}

function collectProbeCandidates(
  sfc: ParsedSfc,
  localImports: ReadonlyMap<string, LocalComposableImportBinding>,
): ProbeCandidate[] {
  if (!sfc.scriptAst || localImports.size === 0) return []
  const candidates: ProbeCandidate[] = []

  for (const stmt of sfc.scriptAst.body) {
    if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) continue
    const decl = stmt.declarations[0]!
    const init = unwrapTsExpr(decl.init)
    if (!init || init.type !== 'CallExpression') continue

    if (init.callee.type === 'Identifier' && isComposableName(init.callee.name)) {
      const binding = localImports.get(init.callee.name)
      if (binding) {
        candidates.push({ binding, propName: null, declId: decl.id, callExpr: init })
      }
      continue
    }

    if (
      init.callee.type === 'MemberExpression' &&
      !init.callee.computed &&
      init.callee.object.type === 'Identifier' &&
      init.callee.property.type === 'Identifier' &&
      isComposableName(init.callee.property.name)
    ) {
      const binding = localImports.get(init.callee.object.name)
      if (binding) {
        candidates.push({
          binding,
          propName: init.callee.property.name,
          declId: decl.id,
          callExpr: init,
        })
      }
    }
  }
  return candidates
}

function evaluateStaticCallArgs(
  callExpr: CallExpression,
  scriptContent: string,
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  filePath: string,
): unknown[] | null {
  const args: unknown[] = []
  for (const arg of callExpr.arguments) {
    if (arg.type === 'SpreadElement') return null
    const argSrc = sliceNodeSource(scriptContent, arg).trim()
    if (!argSrc) return null
    if (!isProbeExpression(arg)) return null
    const freeIds = extractFreeIdentifiers(argSrc)
    for (const id of freeIds) {
      if (
        analyzed.reactiveVarNames.has(id) ||
        analyzed.reactivePropNames.has(id) ||
        analyzed.templateRefs.has(id) ||
        analyzed.nonStaticBindings.has(id) ||
        (!Object.hasOwn(staticScope, id) && id !== 'undefined')
      ) {
        return null
      }
    }
    try {
      const val = evaluateStaticExpression(argSrc, staticScope, filePath)
      if (val === undefined) args.push(undefined)
      else {
        const copy = unwrapJsonSerializable(val)
        if (!copy.ok) return null
        args.push(copy.value)
      }
    } catch {
      return null
    }
  }
  return args
}

function compilePatternExtractor(
  declId: Node,
  scriptContent: string,
): ((val: unknown) => Record<string, unknown>) | null {
  if (declId.type === 'Identifier') {
    const name = declId.name
    return (val: unknown) => ({ [name]: val })
  }
  const patternSrc = sliceNodeSource(scriptContent, declId).trim()
  if (!patternSrc) return null
  try {
    const { expr: fnAst } = parseJsExpression(`(${patternSrc}) => {}`)
    if (!isProbeExpression(fnAst) || extractFreeIdentifiers(`(${patternSrc}) => {}`).size)
      return null
    if (fnAst.type !== 'ArrowFunctionExpression' || fnAst.params.length === 0) return null
    const collected = new Set<string>()
    for (const param of fnAst.params) collectBindingNames(param, collected)
    const names = [...collected]
    if (names.length === 0) return null
    const extractorTs = `((${patternSrc}) => ({ ${names.join(', ')} }))`
    const extractorJs = stripTsExpressionForEval(extractorTs, parseJsExpression(extractorTs).expr)
    return new Function('__val__', `"use strict"; return ${extractorJs}(__val__);`) as (
      val: unknown,
    ) => Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Conservatively probe local pure-state `useXxx(...)` composables at build time
 * to seed `initialScope` for static HTML pre-rendering. Any browser-global access,
 * side effect, non-serializable value, or thrown error silently aborts probing
 * and falls back to client-only empty initial HTML.
 */
export function probeLocalComposables(
  ctx: CompilePageContext,
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  filePath: string,
): Map<string, unknown> {
  const probed = new Map<string, unknown>()
  if (
    !ctx.resolver ||
    analyzed.localBrowserImports.length === 0 ||
    analyzed.composableBindings.size === 0 ||
    !sfc.scriptAst ||
    sfc.scriptContent === null
  ) {
    return probed
  }

  const localImports = collectLocalComposableImportMap(ctx, sfc, analyzed, filePath)
  const candidates = collectProbeCandidates(sfc, localImports)
  if (candidates.length === 0) return probed

  const modules = new Map<string, ReturnType<typeof collectProbeFunctions>>()
  for (const cand of candidates) {
    const evalArgs = ctx.withRuntime(() =>
      evaluateStaticCallArgs(cand.callExpr, sfc.scriptContent!, analyzed, staticScope, filePath),
    )
    if (!evalArgs) continue

    const { resolvedPath, importedName } = cand.binding
    if (cand.propName !== null && importedName !== '*') continue
    let mod = modules.get(resolvedPath)
    if (!mod) {
      try {
        const source = ctx.resolver.readFile(resolvedPath)
        mod = ctx.withRuntime(() => collectProbeFunctions(source))
        modules.set(resolvedPath, mod)
      } catch {
        continue
      }
    }
    const fn = mod.get(cand.propName ?? importedName)
    if (!fn) continue

    const extractor = ctx.withRuntime(() =>
      compilePatternExtractor(cand.declId, sfc.scriptContent!),
    )
    if (!extractor) continue

    try {
      const rawResult = fn(...evalArgs)
      if (rawResult && typeof (rawResult as { then?: unknown }).then === 'function') {
        void Promise.resolve(rawResult).catch(() => {})
        continue
      }
      const extracted = extractor(rawResult)
      const out = new Map<string, unknown>()
      for (const [name, rawVal] of Object.entries(extracted)) {
        const unwrapped = unwrapTopLevelBinding(rawVal)
        if (unwrapped.ok) out.set(name, unwrapped.value)
      }
      for (const [name, val] of out) probed.set(name, val)
      if (out.size) ctx.usedFiles.add(resolvedPath)
    } catch {
      continue
    }
  }

  return probed
}
