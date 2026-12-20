import MagicString from 'magic-string'
import type { BlockStatement, Node, Statement } from 'oxc-parser'
import type { ParsedSfc } from '../sfc/parse.js'
import type { AnalyzedScript } from '../sfc/analyze-script.js'
import {
  type AstScope,
  type AstScopeAnalysis,
  analyzeAstScope,
  isAstNode,
  parseScriptAst,
} from '../utils/ast.js'
import { stripTypeScriptCached } from '../utils/eval/ast-cache.js'
import { computedGetterName } from '../utils/expr.js'
import { formatAttrSelectorLiteral } from './dom-helpers.js'
import {
  REF_VALUE_READ_METHODS,
  collectLhsRefWrites,
  getRootRefValueName,
  isDirectRefValue,
  type ShadowCheck,
} from './helpers/pruning/ast.js'
import {
  findArrowTokenAfter,
  findOuterExprSpan,
  formatUpdateCalls,
  rewriteBrowserImportStatement,
  rewriteEmitCall,
} from './helpers/shared-transform.js'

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
  scopeAnalysis: AstScopeAnalysis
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
  const program = sfc.scriptAst ?? parseScriptAst(source, false).program
  const scopeAnalysis = analyzeAstScope(program)
  const ms = new MagicString(source)
  const rwCtx: RewriteCtx = {
    source,
    ms,
    scopeAnalysis,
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
      rewriteBrowserImportStatement({
        stmt,
        source,
        ms,
        vendorPrefix,
        topImports,
        usedNpmPackages,
      })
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
            rewriteInnerExpressions(arg, rwCtx, scopeAnalysis.rootScope)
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
            rewriteInnerExpressions(
              arg,
              { ...rwCtx, refUpdateFnMap: new Map() },
              scopeAnalysis.rootScope,
            )
          }
          return
        }

        const tplRef = analyzed.templateRefs.get(varName)
        if (tplRef && decl.init) {
          const isRootSelf =
            queryRoot === 'root' && rootElementSelectors.has(`data-ref=${tplRef.refKey}`)
          const selectorLit = formatAttrSelectorLiteral('data-ref', tplRef.refKey)
          ms.overwrite(
            decl.init.start,
            decl.init.end,
            isRootSelf ? 'root' : `${queryRoot}.querySelector(${selectorLit})`,
          )
          return
        }
      }
    }

    rewriteSingleStatement(stmt, rwCtx, scopeAnalysis.rootScope)
  })

  const editedTs = ms.toString().trim()
  return editedTs ? stripTypeScriptCached(editedTs, 'component.ts') : ''
}

function makeShadowCheck(scope: AstScope, rootScope: AstScope): ShadowCheck {
  return (name: string) => {
    const owner = scope.find_owner(name)
    return owner !== null && owner !== rootScope
  }
}

function rewriteInnerExpressions(root: Node, ctx: RewriteCtx, parentScope: AstScope): Set<string> {
  const {
    source,
    ms,
    scopeAnalysis,
    refNames,
    computedNames,
    templateRefNames,
    emitVarName,
    refUpdateFnMap,
  } = ctx
  const rootScope = scopeAnalysis.rootScope
  const mutatedRefs = new Set<string>()

  const visit = (node: Node, activeScope: AstScope, isFunctionBoundary: boolean): void => {
    const scope = scopeAnalysis.scopeMap.get(node) ?? activeScope
    const isShadowed = makeShadowCheck(scope, rootScope)

    if (node.type === 'IfStatement') {
      visit(node.test, scope, false)
      rewriteBranchStatement(node.consequent, ctx, scope)
      if (node.alternate) rewriteBranchStatement(node.alternate, ctx, scope)
      return
    }
    if (node.type === 'SwitchCase') {
      if (node.test) visit(node.test, scope, false)
      rewriteStatementList(node.consequent, ctx, scope)
      return
    }
    if (node.type === 'ForStatement') {
      if (node.init) visit(node.init, scope, false)
      if (node.test) visit(node.test, scope, false)
      if (node.update) visit(node.update, scope, false)
      rewriteBranchStatement(node.body, ctx, scope)
      return
    }
    if (node.type === 'ForOfStatement' || node.type === 'ForInStatement') {
      if (node.left.type !== 'VariableDeclaration') {
        collectLhsRefWrites(node.left, refNames, isShadowed, mutatedRefs)
      }
      visit(node.left, scope, false)
      visit(node.right, scope, false)
      rewriteBranchStatement(node.body, ctx, scope)
      return
    }
    if (node.type === 'WhileStatement' || node.type === 'DoWhileStatement') {
      visit(node.test, scope, false)
      rewriteBranchStatement(node.body, ctx, scope)
      return
    }
    if (node.type === 'BlockStatement' && !isFunctionBoundary) {
      rewriteBlockStatements(node, ctx, scope)
      return
    }

    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      for (const p of node.params) visit(p, scope, false)
      if (node.type === 'ArrowFunctionExpression' && node.body.type !== 'BlockStatement') {
        const bodyMutated = rewriteInnerExpressions(node.body, ctx, scope)
        const calls = formatUpdateCalls(bodyMutated, refUpdateFnMap, ' ')
        if (calls) {
          const arrowEnd = findArrowTokenAfter(source, node)
          const { outerStart, outerEnd } = findOuterExprSpan(
            source,
            arrowEnd,
            node.body.start,
            node.body.end,
          )
          ms.prependLeft(outerStart, '{ const __r = ')
          ms.appendRight(outerEnd, `; ${calls} return __r }`)
        }
      } else if (node.body?.type === 'BlockStatement') {
        rewriteBlockStatements(node.body, ctx, scopeAnalysis.scopeMap.get(node.body) ?? scope)
      }
      return
    }

    if (node.type === 'AssignmentExpression') {
      collectLhsRefWrites(node.left, refNames, isShadowed, mutatedRefs)
      visit(node.left, scope, false)
      visit(node.right, scope, false)
      return
    }

    if (
      node.type === 'UpdateExpression' ||
      (node.type === 'UnaryExpression' && node.operator === 'delete')
    ) {
      const rootRef = getRootRefValueName(node.argument, refNames, isShadowed)
      if (rootRef) mutatedRefs.add(rootRef)
      visit(node.argument, scope, false)
      return
    }

    if (node.type === 'CallExpression') {
      if (node.callee.type === 'MemberExpression') {
        const rootRef = getRootRefValueName(node.callee.object, refNames, isShadowed)
        if (rootRef) {
          const methodName =
            !node.callee.computed && node.callee.property.type === 'Identifier'
              ? node.callee.property.name
              : null
          if (!methodName || !REF_VALUE_READ_METHODS.has(methodName)) {
            mutatedRefs.add(rootRef)
          }
        }
      }
      const effectiveEmit = emitVarName && !isShadowed(emitVarName) ? emitVarName : null
      if (rewriteEmitCall(node, ms, effectiveEmit, (arg) => visit(arg, scope, false))) return
    }

    if (
      isDirectRefValue(node, refNames, isShadowed) ||
      isDirectRefValue(node, templateRefNames, isShadowed)
    ) {
      const member = node as { object: { end: number }; end: number }
      ms.remove(member.object.end, member.end)
      return
    }

    const computedName = isDirectRefValue(node, computedNames, isShadowed)
    if (computedName) {
      ms.overwrite(node.start, node.end, `${computedGetterName(computedName)}()`)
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
        for (const item of v) if (isAstNode(item)) visit(item, scope, false)
      } else if (isAstNode(v)) {
        visit(v, scope, false)
      }
    }
  }

  visit(root, parentScope, false)
  return mutatedRefs
}

function rewriteBlockStatements(block: BlockStatement, ctx: RewriteCtx, scope: AstScope): void {
  rewriteStatementList(block.body, ctx, ctx.scopeAnalysis.scopeMap.get(block) ?? scope)
}

function rewriteStatementList(stmts: Statement[], ctx: RewriteCtx, scope: AstScope): void {
  for (const stmt of stmts) rewriteSingleStatement(stmt, ctx, scope)
}

const CAN_EMIT_STMT_UPDATES = new Set([
  'ExpressionStatement',
  'VariableDeclaration',
  'ForStatement',
  'ForOfStatement',
  'ForInStatement',
  'WhileStatement',
  'DoWhileStatement',
  'IfStatement',
  'SwitchStatement',
  'LabeledStatement',
])

function hasTrailingStmtTerminator(source: string, stmt: Statement): boolean {
  const trimmedEnd = source.slice(stmt.start, stmt.end).trimEnd()
  return trimmedEnd.endsWith(';') || trimmedEnd.endsWith('}')
}

function rewriteSingleStatement(stmt: Statement, ctx: RewriteCtx, scope: AstScope): void {
  if (stmt.type === 'ReturnStatement' && stmt.argument) {
    const mutatedRefs = rewriteInnerExpressions(stmt.argument, ctx, scope)
    const calls = formatUpdateCalls(mutatedRefs, ctx.refUpdateFnMap, ' ')
    if (calls) {
      const { outerStart, outerEnd } = findOuterExprSpan(
        ctx.source,
        stmt.start + 6,
        stmt.argument.start,
        stmt.argument.end,
      )
      ctx.ms.overwrite(stmt.start, outerStart, '{ const __r = ')
      if (outerEnd < stmt.end) ctx.ms.overwrite(outerEnd, stmt.end, `; ${calls} return __r }`)
      else ctx.ms.appendRight(outerEnd, `; ${calls} return __r }`)
    }
    return
  }

  const mutatedRefs = rewriteInnerExpressions(stmt, ctx, scope)
  const calls = formatUpdateCalls(mutatedRefs, ctx.refUpdateFnMap)
  if (calls && CAN_EMIT_STMT_UPDATES.has(stmt.type)) {
    ctx.ms.appendRight(
      stmt.end,
      hasTrailingStmtTerminator(ctx.source, stmt) ? `\n${calls}` : `;\n${calls}`,
    )
  }
}

function rewriteBranchStatement(stmt: Statement, ctx: RewriteCtx, scope: AstScope): void {
  if (stmt.type === 'BlockStatement') {
    rewriteBlockStatements(stmt, ctx, scope)
    return
  }
  if (stmt.type === 'ReturnStatement') {
    rewriteSingleStatement(stmt, ctx, scope)
    return
  }
  const mutatedRefs = rewriteInnerExpressions(stmt, ctx, scope)
  const calls = formatUpdateCalls(mutatedRefs, ctx.refUpdateFnMap, ' ')
  if (calls && CAN_EMIT_STMT_UPDATES.has(stmt.type)) {
    ctx.ms.prependLeft(stmt.start, '{ ')
    ctx.ms.appendRight(
      stmt.end,
      hasTrailingStmtTerminator(ctx.source, stmt) ? ` ${calls} }` : `; ${calls} }`,
    )
  }
}
