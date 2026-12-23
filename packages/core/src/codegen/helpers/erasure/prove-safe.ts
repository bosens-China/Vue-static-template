import type { Node, Program, Statement } from 'oxc-parser'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../../sfc/parse.js'
import { analyzeAstScope, isNonReferenceKeyPosition } from '../../../utils/ast.js'
import { isBindingIdentifierPosition } from '../../../utils/expr.js'
import { collectLhsRefWrites, getRootRefValueName, isDirectRefValue } from '../pruning/ast.js'
import {
  PRIMITIVE_READ_METHODS,
  PRIMITIVE_READ_PROPS,
  hasNonPrimitiveScopeRefBinding,
  isDefinitelyNonPrimitiveExpr,
  isProvablyPrimitiveExpr,
} from './primitive-check.js'
import { checkRefAndComputedInits, type RefErasureBlocker } from './ref-init-check.js'
import {
  doesRefValueEscape,
  findTemplateNonScalarRefUsage,
  isSafeRefWritePosition,
  resolveNearestScope,
  subtreeHasExitOrImpureCall,
  walkRuntimeAstWithAncestors,
} from './write-safety.js'

export { hasNonPrimitiveScopeRefBinding, type RefErasureBlocker }

function firstTouchedBoxedName(
  lhs: Node,
  boxedNames: ReadonlySet<string>,
  isShadowed: (name: string) => boolean,
): string | null {
  const out = new Set<string>()
  collectLhsRefWrites(lhs, boxedNames, isShadowed, out)
  return out.values().next().value ?? null
}

export function findFirstRefErasureBlocker(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): RefErasureBlocker | null {
  if (analyzed.refs.size === 0 && analyzed.computeds.size === 0) return null
  if (!sfc.scriptAst) return null

  const program: Program = sfc.scriptAst
  const refNames = new Set(analyzed.refs.keys())
  const computedNames = new Set(analyzed.computeds.keys())
  const templateRefNames = new Set(analyzed.templateRefs.keys())
  const allBoxedNames = new Set([...refNames, ...computedNames])

  const initCheck = checkRefAndComputedInits(
    program,
    analyzed,
    refNames,
    computedNames,
    sfc.scriptGeneric,
  )
  if (initCheck.blocker) return initCheck.blocker
  const { knownPrimitives, knownNonPrimitives, strictlyPrimitiveRefs, uncertainRefs } = initCheck

  const scopeAnalysis = analyzeAstScope(program)
  const rootScope = scopeAnalysis.rootScope
  let blocker: RefErasureBlocker | null = null

  const checkStatementTree = (stmt: Statement, index: number): void => {
    if (includedIndices && !includedIndices.has(index)) return
    if (stmt.type === 'ImportDeclaration') return

    const ancestorStack: Node[] = []
    walkRuntimeAstWithAncestors(stmt, ancestorStack, (node, parent, key) => {
      if (blocker) return false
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
          blocker = {
            identifier: node.name,
            node,
            message: `\`${node.name}\` is referenced directly without \`.value\`, preventing compile-time erasure.`,
          }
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
            blocker = {
              identifier: directRef,
              node: parent,
              message: `\`${directRef}.value\` accesses non-primitive member \`${propName ?? '[computed]'}\`, preventing compile-time erasure.`,
            }
            return false
          }
        } else if (uncertainRefs.has(directRef) && doesRefValueEscape(ancestorStack)) {
          blocker = {
            identifier: directRef,
            node,
            message: `\`${directRef}.value\` may hold a non-primitive value and escapes to an external binding or call.`,
          }
          return false
        }
      }

      if (node.type === 'AssignmentExpression') {
        const directLhs = isDirectRefValue(node.left, refNames, isShadowed)
        const rootLhs = getRootRefValueName(node.left, refNames, isShadowed)
        const touched = !directLhs
          ? firstTouchedBoxedName(node.left, allBoxedNames, isShadowed)
          : null
        if ((rootLhs && !directLhs) || touched) {
          const id = rootLhs ?? touched ?? undefined
          blocker = {
            identifier: id,
            node,
            message: `\`${id ?? 'ref'}.value\` is mutated via nested property or destructuring assignment, preventing compile-time erasure.`,
          }
          return false
        }
        if (directLhs) {
          const mayAssignObjectRhs =
            node.operator === '=' ||
            node.operator === '||=' ||
            node.operator === '&&=' ||
            node.operator === '??='
          if (mayAssignObjectRhs && isDefinitelyNonPrimitiveExpr(node.right, knownNonPrimitives)) {
            blocker = {
              identifier: directLhs,
              node,
              message: `\`${directLhs}.value\` is assigned a non-primitive value, preventing compile-time erasure.`,
            }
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
            blocker = {
              identifier: directLhs,
              node,
              message: `\`${directLhs}.value\` is written in a control-flow or expression position that cannot be safely erased at compile time.`,
            }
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
          blocker = {
            identifier: rootArg,
            node,
            message: `\`${rootArg}.value\` is mutated via nested update or \`delete\`, preventing compile-time erasure.`,
          }
          return false
        }
        if (
          directArg &&
          !isSafeRefWritePosition(node, ancestorStack, templateRefNames, isShadowed)
        ) {
          blocker = {
            identifier: directArg,
            node,
            message: `\`${directArg}.value\` is updated in a control-flow or expression position that cannot be safely erased at compile time.`,
          }
          return false
        }
      } else if (
        (node.type === 'ForOfStatement' || node.type === 'ForInStatement') &&
        node.left.type !== 'VariableDeclaration'
      ) {
        const directLeft = isDirectRefValue(node.left, refNames, isShadowed)
        const rootLeft = getRootRefValueName(node.left, refNames, isShadowed)
        const touched = !directLeft
          ? firstTouchedBoxedName(node.left, allBoxedNames, isShadowed)
          : null
        if (
          (rootLeft && !directLeft) ||
          touched ||
          (directLeft && subtreeHasExitOrImpureCall(node.body))
        ) {
          const id = directLeft ?? rootLeft ?? touched ?? undefined
          blocker = {
            identifier: id,
            node,
            message: `\`${id ?? 'ref'}.value\` is written in a loop that cannot be safely erased at compile time.`,
          }
          return false
        }
      }
      return undefined
    })
  }

  program.body.forEach((stmt, index) => {
    if (!blocker) checkStatementTree(stmt, index)
  })
  if (blocker) return blocker

  if (uncertainRefs.size > 0) {
    program.body.forEach((stmt, index) => {
      if (blocker || (includedIndices && !includedIndices.has(index))) return
      if (stmt.type === 'ImportDeclaration') return
      const ancestorStack: Node[] = []
      walkRuntimeAstWithAncestors(stmt, ancestorStack, (node) => {
        if (blocker) return false
        const activeScope = resolveNearestScope(ancestorStack, scopeAnalysis)
        const isShadowed = (name: string): boolean => {
          const owner = activeScope.find_owner(name)
          return owner !== null && owner !== rootScope
        }
        const direct = isDirectRefValue(node, uncertainRefs, isShadowed)
        if (direct && doesRefValueEscape(ancestorStack)) {
          blocker = {
            identifier: direct,
            node,
            message: `\`${direct}.value\` may hold a non-primitive value and escapes to an external binding or call.`,
          }
          return false
        }
        return undefined
      })
    })
    if (blocker) return blocker
    const tplRef = sfc.templateAst
      ? findTemplateNonScalarRefUsage(sfc.templateAst.children, uncertainRefs)
      : null
    if (tplRef) {
      const def = analyzed.refs.get(tplRef)
      return {
        identifier: tplRef,
        node: def ? program.body[def.statementIndex] : undefined,
        message: `\`${tplRef}\` may hold a non-primitive value and is used in a non-scalar template expression.`,
      }
    }
  }

  return null
}

export function canSafelyEraseComponentRefs(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): boolean {
  if (analyzed.useSignalRuntime) return false
  return findFirstRefErasureBlocker(sfc, analyzed, includedIndices) === null
}
