import MagicString from 'magic-string'
import type { Expression, Node } from 'oxc-parser'
import { REACTIVITY_RUNTIME_PACKAGE } from '../macros.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import type { ParsedSfc } from '../sfc/parse.js'
import { collectBindingNames, isAstNode, parseJsExpression, parseScriptAst } from '../utils/ast.js'
import { stripTypeScriptCached } from '../utils/eval/ast-cache.js'
import { applyPatches, rewriteExpressionForRuntime } from '../utils/expr.js'
import { buildPropSignalMap, rewriteReactivePropRefs } from './helpers/props/index.js'
import { rewriteAllEmitCalls, rewriteBrowserImportStatement } from './helpers/shared-transform.js'
import type { TrackedUpdateEntry } from './ref-deps.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

export interface SignalUnwrapSets {
  unwrapNames: Set<string>
  objectVars: Set<string>
}

export function buildSignalUnwrapSets(analyzed: AnalyzedScript): SignalUnwrapSets {
  const unwrapNames = new Set<string>([
    ...analyzed.refs.keys(),
    ...analyzed.computeds.keys(),
    ...analyzed.composableBindings,
  ])
  return {
    unwrapNames,
    objectVars: new Set(analyzed.composableObjectVars),
  }
}

export function rewriteTemplateExpr(
  expr: string,
  analyzed: AnalyzedScript,
  staticSubs: ReadonlyMap<string, unknown>,
  localVars: ReadonlySet<string> = EMPTY_SET,
  isEventHandler: boolean | 'callback' = false,
): string {
  if (!analyzed.useSignalRuntime) {
    return rewriteExpressionForRuntime(
      expr,
      new Set(analyzed.computeds.keys()),
      new Set(analyzed.templateRefs.keys()),
      staticSubs,
      localVars,
    )
  }

  const staticRewritten = rewriteExpressionForRuntime(
    expr,
    EMPTY_SET,
    EMPTY_SET,
    staticSubs,
    localVars,
  )
  const { unwrapNames, objectVars } = buildSignalUnwrapSets(analyzed)
  const propSignalMap = buildPropSignalMap(analyzed)
  return rewriteSignalExpr(
    staticRewritten,
    unwrapNames,
    objectVars,
    localVars,
    isEventHandler,
    propSignalMap,
  )
}

export function rewriteSignalExpr(
  expr: string,
  unwrapNames: ReadonlySet<string>,
  objectVars: ReadonlySet<string>,
  localVars: ReadonlySet<string> = EMPTY_SET,
  isEventHandler: boolean | 'callback' = false,
  propSignalMap?: ReadonlyMap<string, string>,
): string {
  let parsed: { expr: Expression; offsetShift: number }
  try {
    parsed = parseJsExpression(expr)
  } catch {
    return expr
  }

  const shift = parsed.offsetShift
  const patches: Array<{ start: number; end: number; replacement: string }> = []

  const visit = (node: Node, locals: Set<string>): void => {
    const start = ('start' in node && typeof node.start === 'number' ? node.start : shift) - shift
    const end = ('end' in node && typeof node.end === 'number' ? node.end : shift) - shift

    if (node.type === 'Identifier') {
      if (!locals.has(node.name)) {
        const propSig = propSignalMap?.get(node.name)
        if (propSig) {
          patches.push({ start, end, replacement: `${propSig}.value` })
        } else if (unwrapNames.has(node.name)) {
          patches.push({ start, end, replacement: `unref(${node.name})` })
        }
      }
      return
    }

    if (node.type === 'CallExpression') {
      if (node.callee.type === 'MemberExpression') {
        if (node.callee.object.type === 'Identifier' && !locals.has(node.callee.object.name)) {
          const objStart = node.callee.object.start - shift
          const objEnd = node.callee.object.end - shift
          const propSig = propSignalMap?.get(node.callee.object.name)
          if (propSig) {
            patches.push({ start: objStart, end: objEnd, replacement: `${propSig}.value` })
          } else if (unwrapNames.has(node.callee.object.name)) {
            patches.push({
              start: objStart,
              end: objEnd,
              replacement: `unref(${node.callee.object.name})`,
            })
          }
        } else if (node.callee.object.type !== 'Identifier') {
          visit(node.callee.object, locals)
        }
        if (node.callee.computed) visit(node.callee.property, locals)
      } else if (
        node.callee.type === 'Identifier' &&
        !locals.has(node.callee.name) &&
        propSignalMap?.has(node.callee.name)
      ) {
        const cStart = node.callee.start - shift
        const cEnd = node.callee.end - shift
        patches.push({
          start: cStart,
          end: cEnd,
          replacement: `${propSignalMap.get(node.callee.name)!}.value`,
        })
      } else if (node.callee.type !== 'Identifier') {
        visit(node.callee, locals)
      }
      for (const arg of node.arguments) visit(arg, locals)
      return
    }

    if (node.type === 'MemberExpression') {
      if (
        !node.computed &&
        node.object.type === 'Identifier' &&
        !locals.has(node.object.name) &&
        node.property.type === 'Identifier'
      ) {
        if (propSignalMap?.has(node.object.name)) {
          visit(node.object, locals)
          return
        }
        if (node.property.name === 'value') {
          return
        }
        if (objectVars.has(node.object.name)) {
          const op = node.optional ? '?.' : '.'
          patches.push({
            start,
            end,
            replacement: `unref(unref(${node.object.name})${op}${node.property.name})`,
          })
          return
        }
      }
      visit(node.object, locals)
      if (node.computed) visit(node.property, locals)
      return
    }

    if (node.type === 'Property') {
      if (node.shorthand && node.key.type === 'Identifier' && node.value.type === 'Identifier') {
        const name = node.value.name
        if (!locals.has(name)) {
          const propSig = propSignalMap?.get(name)
          if (propSig) {
            patches.push({ start, end, replacement: `${name}: ${propSig}.value` })
          } else if (unwrapNames.has(name)) {
            patches.push({ start, end, replacement: `${name}: unref(${name})` })
          }
        }
        return
      }
      if (node.computed) visit(node.key, locals)
      visit(node.value, locals)
      return
    }

    if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
      const inner = new Set(locals)
      for (const p of node.params) collectBindingNames(p, inner)
      if (node.body) visit(node.body, inner)
      return
    }

    for (const [k, v] of Object.entries(node)) {
      if (k === 'start' || k === 'end' || k === 'typeAnnotation' || k === 'typeArguments') {
        continue
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (isAstNode(item)) visit(item, locals)
        }
      } else if (isAstNode(v)) {
        visit(v, locals)
      }
    }
  }

  const initialLocals = new Set(localVars)
  if (isEventHandler) {
    if (parsed.expr.type === 'Identifier') {
      const propSig = propSignalMap?.get(parsed.expr.name)
      if (!propSig) return expr
      return isEventHandler === 'callback'
        ? `(...__args) => ${propSig}.value?.(...__args)`
        : `${propSig}.value?.($event)`
    }
    if (parsed.expr.type === 'MemberExpression') {
      if (parsed.expr.object.type === 'Identifier' && propSignalMap?.has(parsed.expr.object.name)) {
        visit(parsed.expr, initialLocals)
        const target = applyPatches(expr, patches)
        return isEventHandler === 'callback'
          ? `(...__args) => ${target}?.(...__args)`
          : `${target}?.($event)`
      }
      return expr
    }
    if (parsed.expr.type === 'CallExpression') {
      if (parsed.expr.callee.type === 'Identifier' && propSignalMap?.has(parsed.expr.callee.name)) {
        visit(parsed.expr.callee, initialLocals)
      } else if (
        parsed.expr.callee.type === 'MemberExpression' &&
        parsed.expr.callee.object.type === 'Identifier' &&
        propSignalMap?.has(parsed.expr.callee.object.name)
      ) {
        visit(parsed.expr.callee.object, initialLocals)
      }
      for (const arg of parsed.expr.arguments) visit(arg, initialLocals)
      return applyPatches(expr, patches)
    }
  }

  visit(parsed.expr, initialLocals)
  return applyPatches(expr, patches)
}

export interface SignalScriptTransformArgs {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  queryRoot: string
  vendorPrefix: string
  emitVarName: string | null
  rootElementSelectors: ReadonlySet<string>
  templateRefElVarByKey: ReadonlyMap<string, string>
  localModuleImportMap: ReadonlyMap<string, string>
  foldedRefInits?: ReadonlyMap<string, string>
  propSignalMap?: ReadonlyMap<string, string>
  topImports: string[]
  usedNpmPackages: string[]
}

export function transformSignalUserScript(args: SignalScriptTransformArgs): string {
  const {
    sfc,
    analyzed,
    queryRoot,
    vendorPrefix,
    emitVarName,
    rootElementSelectors,
    templateRefElVarByKey,
    localModuleImportMap,
    foldedRefInits,
    propSignalMap,
    topImports,
    usedNpmPackages,
  } = args

  if (!sfc.scriptContent) return ''
  const source = sfc.scriptContent
  const program = sfc.scriptAst ?? parseScriptAst(source, false).program
  const ms = new MagicString(source)
  const localBrowserIndices = new Set(analyzed.localBrowserImports.map((i) => i.statementIndex))

  program.body.forEach((stmt, index) => {
    if (!analyzed.browserStatementIndices.has(index)) {
      ms.remove(stmt.start, stmt.end)
      return
    }

    if (stmt.type === 'ImportDeclaration') {
      const origSpec = stmt.source.value
      rewriteBrowserImportStatement({
        stmt,
        source,
        ms,
        vendorPrefix,
        topImports,
        usedNpmPackages,
        localModuleTarget: localBrowserIndices.has(index)
          ? (localModuleImportMap.get(origSpec) ?? origSpec)
          : undefined,
      })
      return
    }

    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (decl.id.type === 'Identifier' && decl.init) {
        const folded = foldedRefInits?.get(decl.id.name)
        if (folded !== undefined && decl.init.type === 'CallExpression' && decl.init.arguments[0]) {
          const arg = decl.init.arguments[0]
          ms.overwrite(arg.start, arg.end, folded)
          return
        }
        const tplRef = analyzed.templateRefs.get(decl.id.name)
        if (tplRef) {
          const existingElVar = templateRefElVarByKey.get(tplRef.refKey)
          const isRootSelf =
            queryRoot === 'root' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
          const elExpr =
            existingElVar ??
            (isRootSelf ? 'root' : `${queryRoot}.querySelector('[data-ref="${tplRef.refKey}"]')`)
          ms.overwrite(decl.init.start, decl.init.end, `{ value: ${elExpr} }`)
          return
        }
        if (analyzed.computeds.has(decl.id.name) && decl.init.type === 'CallExpression') {
          if (!/\/\*\s*[#@]__PURE__\s*\*\/\s*$/.test(source.slice(stmt.start, decl.init.start))) {
            ms.prependLeft(decl.init.start, '/*#__PURE__*/ ')
          }
        }
      }
    }

    if (emitVarName) {
      rewriteAllEmitCalls(stmt, ms, emitVarName)
    }
  })

  if (propSignalMap && propSignalMap.size > 0) {
    rewriteReactivePropRefs(program, analyzed.browserStatementIndices, propSignalMap, ms)
  }

  const editedTs = ms.toString().trim()
  if (!editedTs) return ''
  return stripTypeScriptCached(editedTs, 'component.ts')
}

export function buildSignalEffectLines(entries: TrackedUpdateEntry[]): string[] {
  const lines: string[] = []
  let initCounter = 0
  for (const entry of entries) {
    if (entry.skipInitial && entry.line.endsWith('()')) {
      const fnCall = entry.line.slice(0, -2)
      const flag = `__init${++initCounter}`
      lines.push(`let ${flag} = true\neffect(() => {\n  ${fnCall}(${flag})\n  ${flag} = false\n})`)
    } else {
      lines.push(`effect(() => {\n  ${entry.line}\n})`)
    }
  }
  return lines
}

export function addSignalRuntimeImport(params: {
  analyzed: AnalyzedScript
  effectLines: string[]
  emittedCodeParts: string[]
  extraApis?: readonly string[]
  vendorPrefix: string
  topImports: string[]
  usedNpmPackages: string[]
}): void {
  const needed = new Set<string>(params.analyzed.usedReactivityApis)
  if (params.extraApis) {
    for (const api of params.extraApis) needed.add(api)
  }
  if (params.effectLines.length > 0) needed.add('effect')
  const combined = params.emittedCodeParts.join('\n')
  if (/\bunref\s*\(/.test(combined)) needed.add('unref')
  if (needed.size === 0) return

  const sorted = [...needed].sort().join(', ')
  params.topImports.push(
    `import { ${sorted} } from '${params.vendorPrefix}${REACTIVITY_RUNTIME_PACKAGE}.js'`,
  )
  params.usedNpmPackages.push(REACTIVITY_RUNTIME_PACKAGE)
}
