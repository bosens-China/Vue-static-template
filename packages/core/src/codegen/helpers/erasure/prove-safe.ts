import type { Node, Program, Statement } from 'oxc-parser'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../../sfc/parse.js'
import {
  analyzeAstScope,
  extractFreeIdentifiers,
  isNonReferenceKeyPosition,
  parseJsExpression,
} from '../../../utils/ast.js'
import { evaluateStaticExpression, isBindingIdentifierPosition } from '../../../utils/expr.js'
import { collectLhsRefWrites, getRootRefValueName, isDirectRefValue } from '../pruning/ast.js'
import { computePureComputeds } from '../pruning/watch.js'
import {
  PRIMITIVE_READ_METHODS,
  PRIMITIVE_READ_PROPS,
  checkPureComputedReturnsCollection,
  isDefinitelyNonPrimitiveExpr,
  isNonPrimitiveTsType,
  isProvablyPrimitiveExpr,
  isPurelyPrimitiveTsType,
} from './primitive-check.js'
import {
  checkTemplateNonScalarRefUsage,
  doesRefValueEscape,
  isSafeRefWritePosition,
  resolveNearestScope,
  subtreeHasExitOrImpureCall,
  walkRuntimeAstWithAncestors,
} from './write-safety.js'

function patternTouchesBoxedName(
  lhs: Node,
  boxedNames: ReadonlySet<string>,
  isShadowed: (name: string) => boolean,
): boolean {
  const out = new Set<string>()
  collectLhsRefWrites(lhs, boxedNames, isShadowed, out)
  return out.size > 0
}

function classifyStaticAndPropTypes(
  program: Program,
  analyzed: AnalyzedScript,
  refNames: ReadonlySet<string>,
  knownPrimitives: Set<string>,
  knownNonPrimitives: Set<string>,
): void {
  for (const stmt of program.body) {
    if (stmt.type !== 'VariableDeclaration') continue
    for (const decl of stmt.declarations) {
      if (
        decl.init?.type === 'CallExpression' &&
        decl.init.callee.type === 'Identifier' &&
        decl.init.callee.name === 'defineProps'
      ) {
        const typeParam = decl.init.typeArguments?.params[0]
        if (typeParam?.type === 'TSTypeLiteral') {
          for (const member of typeParam.members) {
            if (
              member.type === 'TSPropertySignature' &&
              member.key.type === 'Identifier' &&
              member.typeAnnotation
            ) {
              if (isPurelyPrimitiveTsType(member.typeAnnotation.typeAnnotation)) {
                knownPrimitives.add(member.key.name)
              } else if (isNonPrimitiveTsType(member.typeAnnotation.typeAnnotation)) {
                knownNonPrimitives.add(member.key.name)
              }
            }
          }
        }
      }
      if (decl.id.type === 'Identifier' && decl.init && !refNames.has(decl.id.name)) {
        if (isDefinitelyNonPrimitiveExpr(decl.init, knownNonPrimitives)) {
          knownNonPrimitives.add(decl.id.name)
        } else if (
          stmt.kind === 'const' &&
          isProvablyPrimitiveExpr(decl.init, knownPrimitives, new Set())
        ) {
          knownPrimitives.add(decl.id.name)
        }
      }
    }
  }

  for (const p of analyzed.props) {
    if (
      p.defaultExpr &&
      !knownPrimitives.has(p.localName) &&
      !knownNonPrimitives.has(p.localName)
    ) {
      try {
        const parsedDef = parseJsExpression(p.defaultExpr).expr
        if (isDefinitelyNonPrimitiveExpr(parsedDef, knownNonPrimitives)) {
          knownNonPrimitives.add(p.localName)
        } else if (isProvablyPrimitiveExpr(parsedDef, knownPrimitives, new Set())) {
          knownPrimitives.add(p.localName)
        }
      } catch {
        // Ignore unparseable default expression
      }
    }
  }
}

export function canSafelyEraseComponentRefs(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): boolean {
  if (analyzed.useSignalRuntime) return false
  if (analyzed.refs.size === 0 && analyzed.computeds.size === 0) return true
  if (!sfc.scriptAst) return true

  const program: Program = sfc.scriptAst
  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const templateRefNames = new Set(analyzed.templateRefs.keys())
  const allBoxedNames = new Set([...refNames, ...computedNames])

  const knownPrimitives = new Set<string>(analyzed.useIdVars.map((u) => u.name))
  const knownNonPrimitives = new Set<string>()
  classifyStaticAndPropTypes(program, analyzed, refNames, knownPrimitives, knownNonPrimitives)

  const strictlyPrimitiveRefs = new Set<string>()
  const uncertainRefs = new Set<string>()

  for (const [refName, refDef] of analyzed.refs) {
    const stmt = program.body[refDef.statementIndex]
    if (!stmt || stmt.type !== 'VariableDeclaration') return false
    const decl = stmt.declarations[0]
    if (!decl || decl.init?.type !== 'CallExpression') return false

    const callTypeArg = decl.init.typeArguments?.params[0]
    if (callTypeArg && isNonPrimitiveTsType(callTypeArg)) return false

    const idTypeAnn = (decl.id as unknown as { typeAnnotation?: { typeAnnotation?: Node } })
      .typeAnnotation?.typeAnnotation
    if (
      idTypeAnn?.type === 'TSTypeReference' &&
      'typeArguments' in idTypeAnn &&
      idTypeAnn.typeArguments?.params[0] &&
      isNonPrimitiveTsType(idTypeAnn.typeArguments.params[0])
    ) {
      return false
    }

    const arg = decl.init.arguments[0]
    if (arg && isDefinitelyNonPrimitiveExpr(arg, knownNonPrimitives)) return false
    const hasPrimitiveType = Boolean(callTypeArg && isPurelyPrimitiveTsType(callTypeArg))
    if (
      hasPrimitiveType ||
      !arg ||
      isProvablyPrimitiveExpr(arg, knownPrimitives, strictlyPrimitiveRefs)
    ) {
      strictlyPrimitiveRefs.add(refName)
    } else {
      uncertainRefs.add(refName)
    }
  }

  if (computedNames.size > 0) {
    const knownStaticIds = new Set<string>([
      ...analyzed.props
        .filter((p) => !analyzed.reactivePropNames.has(p.localName))
        .map((p) => p.localName),
      ...analyzed.staticConsts.map((c) => c.name),
      ...analyzed.useIdVars.map((u) => u.name),
      ...analyzed.usePageDecls.flatMap((d) => d.boundNames),
      ...(analyzed.usesHref ? ['href'] : []),
    ])
    for (const imp of analyzed.staticDataImports) {
      for (const b of imp.bindings) knownStaticIds.add(b.localName)
    }
    const pureComputeds = computePureComputeds(analyzed, refNames, knownStaticIds)
    if (pureComputeds.size !== computedNames.size) return false
    if (checkPureComputedReturnsCollection(analyzed)) return false
  }

  const scopeAnalysis = analyzeAstScope(program)
  const rootScope = scopeAnalysis.rootScope
  let unsafe = false

  const checkStatementTree = (stmt: Statement, index: number): void => {
    if (includedIndices && !includedIndices.has(index)) return
    if (stmt.type === 'ImportDeclaration') return

    const ancestorStack: Node[] = []
    walkRuntimeAstWithAncestors(stmt, ancestorStack, (node, parent, key) => {
      if (unsafe) return false
      const activeScope = resolveNearestScope(ancestorStack, scopeAnalysis)
      const isShadowed = (name: string): boolean => {
        const owner = activeScope.find_owner(name)
        return owner !== null && owner !== rootScope
      }

      if (node.type === 'Identifier' && allBoxedNames.has(node.name) && !isShadowed(node.name)) {
        if (isNonReferenceKeyPosition(parent, key)) return false
        if (parent?.type === 'VariableDeclarator' && key === 'id' && ancestorStack.length <= 3) {
          return false
        }
        if (isBindingIdentifierPosition(parent, key)) return false
        const isDirectDotValue =
          parent?.type === 'MemberExpression' &&
          key === 'object' &&
          !parent.computed &&
          !parent.optional &&
          parent.property.type === 'Identifier' &&
          parent.property.name === 'value'
        if (!isDirectDotValue) {
          unsafe = true
          return false
        }
      }

      const directRef = isDirectRefValue(node, refNames, isShadowed)
      if (directRef) {
        if (parent?.type === 'MemberExpression' && key === 'object') {
          const propName =
            !parent.computed && parent.property.type === 'Identifier' ? parent.property.name : null
          const grandParent = ancestorStack[ancestorStack.length - 3] ?? null
          const isMethodCall =
            grandParent?.type === 'CallExpression' && grandParent.callee === parent
          const ok = isMethodCall
            ? Boolean(propName && PRIMITIVE_READ_METHODS.has(propName))
            : Boolean(propName && PRIMITIVE_READ_PROPS.has(propName))
          if (!ok) {
            unsafe = true
            return false
          }
        } else if (uncertainRefs.has(directRef) && doesRefValueEscape(ancestorStack)) {
          unsafe = true
          return false
        }
      }

      if (node.type === 'AssignmentExpression') {
        const directLhs = isDirectRefValue(node.left, refNames, isShadowed)
        const rootLhs = getRootRefValueName(node.left, refNames, isShadowed)
        if (
          (rootLhs && !directLhs) ||
          (!directLhs && patternTouchesBoxedName(node.left, allBoxedNames, isShadowed))
        ) {
          unsafe = true
          return false
        }
        if (directLhs) {
          const mayAssignObjectRhs =
            node.operator === '=' ||
            node.operator === '||=' ||
            node.operator === '&&=' ||
            node.operator === '??='
          if (mayAssignObjectRhs && isDefinitelyNonPrimitiveExpr(node.right, knownNonPrimitives)) {
            unsafe = true
            return false
          }
          if (
            mayAssignObjectRhs &&
            !isProvablyPrimitiveExpr(node.right, knownPrimitives, strictlyPrimitiveRefs)
          ) {
            strictlyPrimitiveRefs.delete(directLhs)
            uncertainRefs.add(directLhs)
          }
          if (!isSafeRefWritePosition(node, ancestorStack, templateRefNames, isShadowed)) {
            unsafe = true
            return false
          }
        }
      } else if (
        node.type === 'UpdateExpression' ||
        (node.type === 'UnaryExpression' && node.operator === 'delete')
      ) {
        const directArg = isDirectRefValue(node.argument, refNames, isShadowed)
        const rootArg = getRootRefValueName(node.argument, refNames, isShadowed)
        if (rootArg && (!directArg || node.type === 'UnaryExpression')) {
          unsafe = true
          return false
        }
        if (
          directArg &&
          !isSafeRefWritePosition(node, ancestorStack, templateRefNames, isShadowed)
        ) {
          unsafe = true
          return false
        }
      } else if (
        (node.type === 'ForOfStatement' || node.type === 'ForInStatement') &&
        node.left.type !== 'VariableDeclaration'
      ) {
        const directLeft = isDirectRefValue(node.left, refNames, isShadowed)
        const rootLeft = getRootRefValueName(node.left, refNames, isShadowed)
        if (
          (rootLeft && !directLeft) ||
          (!directLeft && patternTouchesBoxedName(node.left, allBoxedNames, isShadowed)) ||
          (directLeft && subtreeHasExitOrImpureCall(node.body))
        ) {
          unsafe = true
          return false
        }
      }
      return undefined
    })
  }

  program.body.forEach((stmt, index) => {
    if (!unsafe) checkStatementTree(stmt, index)
  })
  if (unsafe) return false

  if (uncertainRefs.size > 0) {
    program.body.forEach((stmt, index) => {
      if (unsafe || (includedIndices && !includedIndices.has(index))) return
      if (stmt.type === 'ImportDeclaration') return
      const ancestorStack: Node[] = []
      walkRuntimeAstWithAncestors(stmt, ancestorStack, (node) => {
        if (unsafe) return false
        const activeScope = resolveNearestScope(ancestorStack, scopeAnalysis)
        const isShadowed = (name: string): boolean => {
          const owner = activeScope.find_owner(name)
          return owner !== null && owner !== rootScope
        }
        if (
          isDirectRefValue(node, uncertainRefs, isShadowed) &&
          doesRefValueEscape(ancestorStack)
        ) {
          unsafe = true
          return false
        }
        return undefined
      })
    })
    if (unsafe) return false
    if (
      sfc.templateAst &&
      checkTemplateNonScalarRefUsage(sfc.templateAst.children, uncertainRefs)
    ) {
      return false
    }
  }

  return true
}

export function hasNonPrimitiveScopeRefBinding(
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
): boolean {
  if (analyzed.useSignalRuntime || analyzed.refs.size === 0) return false
  for (const refDef of analyzed.refs.values()) {
    const raw = refDef.initExpr.trim()
    if (!raw || raw === 'undefined') continue
    try {
      const exprAst = parseJsExpression(raw).expr
      if (isProvablyPrimitiveExpr(exprAst, new Set(), new Set())) continue
    } catch {
      continue
    }
    const ids = extractFreeIdentifiers(raw)
    let usesScope = false
    for (const id of ids) {
      if (id in staticScope) {
        usesScope = true
        break
      }
    }
    if (!usesScope) continue
    try {
      const val = evaluateStaticExpression(raw, staticScope, '<ref-init>')
      if ((typeof val === 'object' && val !== null) || typeof val === 'function') return true
    } catch {
      // If mixed browser + static expr, check bare identifier fallback only
      if (raw in staticScope) {
        const val = staticScope[raw]
        if ((typeof val === 'object' && val !== null) || typeof val === 'function') return true
      }
    }
  }
  return false
}
