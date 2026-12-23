import { extractRuntimeEmits } from '@vue/compiler-sfc'
import type { Node, Program } from 'oxc-parser'
import type { StaticDataResolver } from '../../types.js'
import { walkAst } from '../../utils/ast.js'
import { toCamelCase } from '../../utils/html.js'
import type { ParsedSfc } from '../parse.js'
import { withMacroTypeResolveSession } from './context.js'
import { parseGenericParamNames } from './generics.js'
import { resolvePropsAndRequiredNames } from './required-props.js'

export {
  analyzeEntryRequiredProps,
  findMissingRequiredProps,
  validateEntryRequiredProps,
  type RequiredPropsInfo,
  type ValidateEntryRequiredPropsOptions,
} from './required-props.js'

export interface ResolvedMacroTypes {
  propNames: string[]
  requiredPropNames: string[]
  emitEvents: string[]
  typeDependencies: string[]
}

function extractOxcDestructuredDefaults(stmt: Node): Set<string> {
  const defaulted = new Set<string>()
  if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) return defaulted
  const id = stmt.declarations[0]?.id
  if (!id || id.type !== 'ObjectPattern') return defaulted
  for (const prop of id.properties) {
    if (prop.type === 'RestElement' || prop.computed) continue
    if (prop.value.type !== 'AssignmentPattern') continue
    const propName =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal' &&
            (typeof prop.key.value === 'string' || typeof prop.key.value === 'number')
          ? String(prop.key.value)
          : null
    if (!propName) continue
    defaulted.add(propName)
    defaulted.add(toCamelCase(propName))
  }
  return defaulted
}

function tryFastResolveSimpleProps(
  scriptAst: Program,
  genericParamNames?: ReadonlySet<string>,
): ResolvedMacroTypes | null {
  const importedNames = new Set<string>()
  let propsTypeNode: Node | null = null
  let defaultedProps = new Set<string>()

  for (const stmt of scriptAst.body) {
    if (stmt.type === 'ImportDeclaration') {
      for (const spec of stmt.specifiers) importedNames.add(spec.local.name)
      continue
    }
    const call =
      stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression'
        ? stmt.expression
        : stmt.type === 'VariableDeclaration' &&
            stmt.declarations.length === 1 &&
            stmt.declarations[0]?.init?.type === 'CallExpression'
          ? stmt.declarations[0].init
          : null
    if (!call || call.callee.type !== 'Identifier') continue
    const name = call.callee.name
    if (name !== 'defineProps' && name !== 'defineEmits') continue
    const firstParam = call.typeArguments?.params[0] ?? null
    if (!firstParam) continue
    if (name === 'defineEmits' || propsTypeNode !== null) return null
    propsTypeNode = firstParam
    defaultedProps = extractOxcDestructuredDefaults(stmt)
  }

  if (!propsTypeNode) {
    return { propNames: [], requiredPropNames: [], emitEvents: [], typeDependencies: [] }
  }
  if (propsTypeNode.type !== 'TSTypeLiteral') return null

  const propsMap: Record<string, boolean> = Object.create(null) as Record<string, boolean>
  for (const member of propsTypeNode.members) {
    if (member.type !== 'TSPropertySignature' || member.computed) return null
    let propName: string | null = null
    if (member.key.type === 'Identifier') propName = member.key.name
    else if (
      member.key.type === 'Literal' &&
      (typeof member.key.value === 'string' || typeof member.key.value === 'number')
    ) {
      propName = String(member.key.value)
    } else return null
    propsMap[propName] = Boolean(member.optional)
  }

  let usesExternalRef = false
  walkAst(propsTypeNode, (node) => {
    if (usesExternalRef) return false
    if (node.type === 'TSImportType') {
      usesExternalRef = true
      return false
    }
    if (node.type === 'TSTypeReference') {
      const rootName =
        node.typeName.type === 'Identifier'
          ? node.typeName.name
          : node.typeName.type === 'TSQualifiedName' && node.typeName.left.type === 'Identifier'
            ? node.typeName.left.name
            : null
      if (rootName && genericParamNames?.has(rootName)) {
        return undefined
      }
      if (!rootName || importedNames.has(rootName)) {
        usesExternalRef = true
        return false
      }
    }
    return undefined
  })
  if (usesExternalRef) return null

  const propNames = Object.keys(propsMap)
  const requiredPropNames = propNames.filter(
    (name) =>
      !propsMap[name] && !defaultedProps.has(name) && !defaultedProps.has(toCamelCase(name)),
  )
  return { propNames, requiredPropNames, emitEvents: [], typeDependencies: [] }
}

export function resolveMacroTypes(
  sfc: ParsedSfc,
  resolver?: StaticDataResolver | null,
): ResolvedMacroTypes {
  const empty: ResolvedMacroTypes = {
    propNames: [],
    requiredPropNames: [],
    emitEvents: [],
    typeDependencies: [],
  }
  if (sfc.scriptContent === null) return empty
  if (sfc.scriptAst) {
    const genericParamNames = sfc.scriptGeneric
      ? parseGenericParamNames(sfc.scriptGeneric)
      : undefined
    const fast = tryFastResolveSimpleProps(sfc.scriptAst, genericParamNames)
    if (fast) return fast
  }

  const resolved = withMacroTypeResolveSession(
    {
      filePath: sfc.filePath,
      scriptContent: sfc.scriptContent,
      scriptLineOffset: sfc.scriptLineOffset,
      scriptGeneric: sfc.scriptGeneric,
      resolver,
    },
    (session) => {
      let propNames: string[] = []
      let requiredPropNames: string[] = []
      if (session.propsMacro) {
        const propsMacro = session.propsMacro
        const res = session.runMacro('defineProps', propsMacro.callStart, () =>
          resolvePropsAndRequiredNames(session.ctx, propsMacro),
        )
        propNames = res.propNames
        requiredPropNames = res.requiredPropNames
      }

      let emitEvents: string[] = []
      if (session.emitsMacro) {
        const emitsMacro = session.emitsMacro
        session.ctx.emitsTypeDecl = emitsMacro.typeNode
        emitEvents = session.runMacro('defineEmits', emitsMacro.callStart, () => [
          ...new Set(extractRuntimeEmits(session.ctx)),
        ])
      }

      return {
        propNames,
        requiredPropNames,
        emitEvents,
        typeDependencies: session.getTypeDependencies(),
      }
    },
  )

  return resolved ?? empty
}
