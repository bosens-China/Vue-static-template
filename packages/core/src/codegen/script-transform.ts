import MagicString from 'magic-string'
import type { BlockStatement, MemberExpression, Node, Statement } from 'oxc-parser'
import { rewriteFrameworkMacroImport } from '../macros.js'
import { getCompilerRuntime } from '../runtime/adapter.js'
import type { ParsedSfc } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import { getStringLiteralValue, isAstNode, parseScriptAst } from '../utils/ast.js'
import { computedGetterName } from '../utils/expr.js'
import { toEmitCallbackName } from '../utils/html.js'

const ARRAY_MUTATION_METHODS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
])

export interface ScriptTransformArgs {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  queryRoot: string
  vendorPrefix: string
  refNames: ReadonlySet<string>
  computedNames: ReadonlySet<string>
  templateRefNames: ReadonlySet<string>
  emitVarName: string | null
  refUpdateFnMap: ReadonlyMap<string, string>
  rootElementSelectors: ReadonlySet<string>
  foldedRefInits?: ReadonlyMap<string, string>
  topImports: string[]
  usedNpmPackages: string[]
}

interface RewriteCtx {
  source: string
  ms: MagicString
  refNames: ReadonlySet<string>
  computedNames: ReadonlySet<string>
  templateRefNames: ReadonlySet<string>
  emitVarName: string | null
  refUpdateFnMap: ReadonlyMap<string, string>
}

export function transformUserScript(args: ScriptTransformArgs): string {
  const {
    sfc,
    analyzed,
    queryRoot,
    vendorPrefix,
    refNames,
    computedNames,
    templateRefNames,
    emitVarName,
    refUpdateFnMap,
    rootElementSelectors,
    foldedRefInits,
    topImports,
    usedNpmPackages,
  } = args

  if (!sfc.scriptContent) return ''
  const source = sfc.scriptContent
  const program = parseScriptAst(source, false).program
  const ms = new MagicString(source)
  const rwCtx: RewriteCtx = {
    source,
    ms,
    refNames,
    computedNames,
    templateRefNames,
    emitVarName,
    refUpdateFnMap,
  }

  program.body.forEach((stmt, index) => {
    if (!analyzed.browserStatementIndices.has(index)) {
      ms.remove(stmt.start, stmt.end)
      return
    }

    if (stmt.type === 'ImportDeclaration') {
      const origSpec = stmt.source.value
      const targetSource = `'${vendorPrefix}${origSpec}.js'`
      const macroRewrite = rewriteFrameworkMacroImport(stmt, targetSource)
      let strippedImport: string | null
      if (macroRewrite.matched) {
        strippedImport = macroRewrite.code
      } else {
        const impMs = new MagicString(source.slice(stmt.start, stmt.end))
        impMs.overwrite(stmt.source.start - stmt.start, stmt.source.end - stmt.start, targetSource)
        strippedImport = getCompilerRuntime().stripTypeScript(impMs.toString(), 'import.ts') || null
      }
      if (strippedImport) {
        usedNpmPackages.push(origSpec)
        topImports.push(strippedImport)
      }
      ms.remove(stmt.start, stmt.end)
      return
    }

    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (decl.id.type === 'Identifier') {
        const varName = decl.id.name
        if (analyzed.refs.has(varName) && decl.init?.type === 'CallExpression') {
          ms.overwrite(stmt.start, decl.id.end, `let ${varName}`)
          const folded = foldedRefInits?.get(varName)
          const arg = decl.init.arguments[0]
          if (folded !== undefined) {
            ms.overwrite(decl.init.start, decl.init.end, folded)
          } else if (arg) {
            ms.remove(decl.init.start, arg.start)
            ms.remove(arg.end, decl.init.end)
            rewriteInnerExpressions(arg, rwCtx)
          } else {
            ms.overwrite(decl.init.start, decl.init.end, 'undefined')
          }
          return
        }

        if (analyzed.computeds.has(varName) && decl.init?.type === 'CallExpression') {
          ms.overwrite(decl.id.start, decl.id.end, computedGetterName(varName))
          const arg = decl.init.arguments[0]
          if (arg) {
            ms.remove(decl.init.start, arg.start)
            ms.remove(arg.end, decl.init.end)
            rewriteInnerExpressions(arg, { ...rwCtx, refUpdateFnMap: new Map() })
          }
          return
        }

        const tplRef = analyzed.templateRefs.get(varName)
        if (tplRef && decl.init) {
          const isRootSelf =
            queryRoot === 'root' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
          ms.overwrite(
            decl.init.start,
            decl.init.end,
            isRootSelf ? 'root' : `${queryRoot}.querySelector('[data-ref="${tplRef.refKey}"]')`,
          )
          return
        }
      }
    }

    const mutatedRefs = rewriteInnerExpressions(stmt, rwCtx)
    const calls = formatUpdateCalls(mutatedRefs, refUpdateFnMap)
    if (calls && isDirectMutationStmt(stmt)) {
      appendUpdateCallsAfterStmt(stmt, calls, rwCtx)
    }
  })

  const editedTs = ms.toString().trim()
  if (!editedTs) return ''

  return getCompilerRuntime().stripTypeScript(editedTs, 'component.ts')
}

function rewriteInnerExpressions(root: Node, ctx: RewriteCtx): Set<string> {
  const { ms, refNames, computedNames, templateRefNames, emitVarName, refUpdateFnMap } = ctx
  const mutatedRefs = new Set<string>()

  const visit = (node: Node, isFunctionBoundary: boolean): void => {
    if (node.type === 'IfStatement') {
      visit(node.test, false)
      rewriteBranchStatement(node.consequent, ctx)
      if (node.alternate) rewriteBranchStatement(node.alternate, ctx)
      return
    }

    if (node.type === 'SwitchCase') {
      if (node.test) visit(node.test, false)
      rewriteStatementList(node.consequent, ctx)
      return
    }

    if (node.type === 'ForStatement') {
      if (node.init) visit(node.init, false)
      if (node.test) visit(node.test, false)
      if (node.update) visit(node.update, false)
      rewriteBranchStatement(node.body, ctx)
      return
    }

    if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') {
      visit(node.left, false)
      visit(node.right, false)
      rewriteBranchStatement(node.body, ctx)
      return
    }

    if (node.type === 'WhileStatement' || node.type === 'DoWhileStatement') {
      visit(node.test, false)
      rewriteBranchStatement(node.body, ctx)
      return
    }

    if (node.type === 'BlockStatement' && !isFunctionBoundary) {
      rewriteBlockStatements(node, ctx)
      return
    }

    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement') {
        const bodyMutated = rewriteInnerExpressions(node.body, ctx)
        const calls = formatUpdateCalls(bodyMutated, refUpdateFnMap, ' ')
        if (calls) {
          ms.prependLeft(node.body.start, '{ ')
          ms.appendRight(node.body.end, `; ${calls} }`)
        }
      } else if (node.body?.type === 'BlockStatement') {
        rewriteBlockStatements(node.body, ctx)
      }
      return
    }

    if (node.type === 'AssignmentExpression' && isRefValueMember(node.left, refNames)) {
      mutatedRefs.add(node.left.object.name)
      ms.remove(node.left.object.end, node.left.end)
      visit(node.right, false)
      return
    }

    if (node.type === 'UpdateExpression' && isRefValueMember(node.argument, refNames)) {
      mutatedRefs.add(node.argument.object.name)
      ms.remove(node.argument.object.end, node.argument.end)
      return
    }

    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'MemberExpression' &&
      !node.callee.computed &&
      node.callee.property.type === 'Identifier' &&
      ARRAY_MUTATION_METHODS.has(node.callee.property.name) &&
      isRefValueMember(node.callee.object, refNames)
    ) {
      mutatedRefs.add(node.callee.object.object.name)
      ms.remove(node.callee.object.object.end, node.callee.object.end)
      for (const arg of node.arguments) visit(arg, false)
      return
    }

    if (
      emitVarName &&
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === emitVarName &&
      node.arguments.length >= 1
    ) {
      const evtName = getStringLiteralValue(node.arguments[0])
      if (evtName !== null) {
        const cbName = toEmitCallbackName(evtName)
        if (node.arguments.length === 1) {
          ms.overwrite(node.start, node.end, `${cbName}?.()`)
        } else {
          const secondArg = node.arguments[1]!
          ms.overwrite(node.start, secondArg.start, `${cbName}?.(`)
          for (let i = 1; i < node.arguments.length; i++) visit(node.arguments[i]!, false)
        }
        return
      }
    }

    if (isRefValueMember(node, refNames) || isRefValueMember(node, templateRefNames)) {
      ms.remove(node.object.end, node.end)
      return
    }

    if (isRefValueMember(node, computedNames)) {
      ms.overwrite(node.start, node.end, `${computedGetterName(node.object.name)}()`)
      return
    }

    for (const [k, v] of Object.entries(node)) {
      if (
        k === 'start' ||
        k === 'end' ||
        k === 'typeAnnotation' ||
        k === 'typeArguments' ||
        k === 'returnType'
      ) {
        continue
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (isAstNode(item)) visit(item, false)
        }
      } else if (isAstNode(v)) {
        visit(v, false)
      }
    }
  }

  visit(root, false)
  return mutatedRefs
}

function rewriteBlockStatements(block: BlockStatement, ctx: RewriteCtx): void {
  rewriteStatementList(block.body, ctx)
}

function rewriteStatementList(stmts: Statement[], ctx: RewriteCtx): void {
  for (const stmt of stmts) {
    const mutatedRefs = rewriteInnerExpressions(stmt, ctx)
    const calls = formatUpdateCalls(mutatedRefs, ctx.refUpdateFnMap)
    if (calls && isDirectMutationStmt(stmt)) {
      appendUpdateCallsAfterStmt(stmt, calls, ctx)
    }
  }
}

function appendUpdateCallsAfterStmt(stmt: Statement, calls: string, ctx: RewriteCtx): void {
  const endsWithSemi = ctx.source.slice(stmt.start, stmt.end).trimEnd().endsWith(';')
  ctx.ms.appendRight(stmt.end, endsWithSemi ? `\n${calls}` : `;\n${calls}`)
}

function rewriteBranchStatement(stmt: Statement, ctx: RewriteCtx): void {
  if (stmt.type === 'BlockStatement') {
    rewriteBlockStatements(stmt, ctx)
    return
  }
  const mutatedRefs = rewriteInnerExpressions(stmt, ctx)
  const calls = formatUpdateCalls(mutatedRefs, ctx.refUpdateFnMap, ' ')
  if (calls && isDirectMutationStmt(stmt)) {
    ctx.ms.prependLeft(stmt.start, '{ ')
    ctx.ms.appendRight(stmt.end, `; ${calls} }`)
  }
}

function formatUpdateCalls(
  mutatedRefs: ReadonlySet<string>,
  refUpdateFnMap: ReadonlyMap<string, string>,
  sep = '\n',
): string {
  const fns: string[] = []
  for (const refName of mutatedRefs) {
    const fnName = refUpdateFnMap.get(refName)
    if (fnName && !fns.includes(fnName)) {
      fns.push(fnName)
    }
  }
  return fns.map((fn) => `${fn}();`).join(sep)
}

function isDirectMutationStmt(stmt: Statement): boolean {
  return stmt.type === 'ExpressionStatement' || stmt.type === 'VariableDeclaration'
}

function isRefValueMember(
  node: Node,
  names: ReadonlySet<string>,
): node is MemberExpression & {
  object: { type: 'Identifier'; name: string; start: number; end: number }
} {
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.object.type === 'Identifier' &&
    names.has(node.object.name) &&
    node.property.type === 'Identifier' &&
    node.property.name === 'value'
  )
}
