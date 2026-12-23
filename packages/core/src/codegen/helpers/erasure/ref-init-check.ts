import type { Node, Program } from 'oxc-parser'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { parseJsExpression } from '../../../utils/ast.js'
import { computePureComputeds } from '../pruning/watch.js'
import {
  collectPrimitiveGenericParams,
  findNonPrimitiveComputedName,
  isDefinitelyNonPrimitiveExpr,
  isNonPrimitiveTsType,
  isProvablyPrimitiveExpr,
  isPurelyPrimitiveTsType,
} from './primitive-check.js'

export interface RefErasureBlocker {
  identifier?: string
  node?: Node
  message: string
}

export interface RefInitCheckResult {
  blocker: RefErasureBlocker | null
  knownPrimitives: Set<string>
  knownNonPrimitives: Set<string>
  strictlyPrimitiveRefs: Set<string>
  uncertainRefs: Set<string>
}

function classifyStaticAndPropTypes(
  program: Program,
  analyzed: AnalyzedScript,
  refNames: ReadonlySet<string>,
  knownPrimitives: Set<string>,
  knownNonPrimitives: Set<string>,
  primitiveGenericParams: ReadonlySet<string>,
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
              if (
                isPurelyPrimitiveTsType(
                  member.typeAnnotation.typeAnnotation,
                  primitiveGenericParams,
                )
              ) {
                knownPrimitives.add(member.key.name)
              } else if (
                isNonPrimitiveTsType(member.typeAnnotation.typeAnnotation, primitiveGenericParams)
              ) {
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

export function collectKnownStaticIds(analyzed: AnalyzedScript): Set<string> {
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
  return knownStaticIds
}

export function checkRefAndComputedInits(
  program: Program,
  analyzed: AnalyzedScript,
  refNames: ReadonlySet<string>,
  computedNames: ReadonlySet<string>,
  scriptGeneric?: string,
): RefInitCheckResult {
  const knownPrimitives = new Set<string>(analyzed.useIdVars.map((u) => u.name))
  const knownNonPrimitives = new Set<string>()
  const primitiveGenericParams = collectPrimitiveGenericParams(scriptGeneric)
  classifyStaticAndPropTypes(
    program,
    analyzed,
    refNames,
    knownPrimitives,
    knownNonPrimitives,
    primitiveGenericParams,
  )

  const strictlyPrimitiveRefs = new Set<string>()
  const uncertainRefs = new Set<string>()
  const fail = (blocker: RefErasureBlocker): RefInitCheckResult => ({
    blocker,
    knownPrimitives,
    knownNonPrimitives,
    strictlyPrimitiveRefs,
    uncertainRefs,
  })

  for (const [refName, refDef] of analyzed.refs) {
    const stmt = program.body[refDef.statementIndex]
    if (!stmt || stmt.type !== 'VariableDeclaration') {
      return fail({
        identifier: refName,
        node: stmt,
        message: `\`${refName}\` declaration cannot be safely erased at compile time.`,
      })
    }
    const decl = stmt.declarations[0]
    if (!decl || decl.init?.type !== 'CallExpression') {
      return fail({
        identifier: refName,
        node: decl ?? stmt,
        message: `\`${refName}\` initializer cannot be safely erased at compile time.`,
      })
    }

    const callTypeArg = decl.init.typeArguments?.params[0]
    if (callTypeArg && isNonPrimitiveTsType(callTypeArg, primitiveGenericParams)) {
      return fail({
        identifier: refName,
        node: decl.init,
        message: `\`${refName}\` has a non-primitive type argument, preventing compile-time erasure.`,
      })
    }

    const idTypeAnn = (decl.id as unknown as { typeAnnotation?: { typeAnnotation?: Node } })
      .typeAnnotation?.typeAnnotation
    if (
      idTypeAnn?.type === 'TSTypeReference' &&
      'typeArguments' in idTypeAnn &&
      idTypeAnn.typeArguments?.params[0] &&
      isNonPrimitiveTsType(idTypeAnn.typeArguments.params[0], primitiveGenericParams)
    ) {
      return fail({
        identifier: refName,
        node: decl.init,
        message: `\`${refName}\` has a non-primitive type annotation, preventing compile-time erasure.`,
      })
    }

    const arg = decl.init.arguments[0]
    if (arg && isDefinitelyNonPrimitiveExpr(arg, knownNonPrimitives)) {
      return fail({
        identifier: refName,
        node: decl.init,
        message: `\`${refName}\` is initialized with a non-primitive value, preventing compile-time erasure.`,
      })
    }
    const hasPrimitiveType = Boolean(
      callTypeArg && isPurelyPrimitiveTsType(callTypeArg, primitiveGenericParams),
    )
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
    const pureComputeds = computePureComputeds(analyzed, refNames, collectKnownStaticIds(analyzed))
    for (const [name, def] of analyzed.computeds) {
      if (!pureComputeds.has(name)) {
        return fail({
          identifier: name,
          node: program.body[def.statementIndex],
          message: `\`${name}\` is a non-pure computed getter, preventing compile-time erasure.`,
        })
      }
    }
    const colComp = findNonPrimitiveComputedName(analyzed)
    if (colComp) {
      const def = analyzed.computeds.get(colComp)
      return fail({
        identifier: colComp,
        node: def ? program.body[def.statementIndex] : undefined,
        message: `Computed \`${colComp}\` returns a non-primitive value or block body, preventing compile-time erasure.`,
      })
    }
  }

  return {
    blocker: null,
    knownPrimitives,
    knownNonPrimitives,
    strictlyPrimitiveRefs,
    uncertainRefs,
  }
}
