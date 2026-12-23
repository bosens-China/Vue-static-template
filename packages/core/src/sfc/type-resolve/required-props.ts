import {
  parse as parseSfcRaw,
  resolveTypeElements,
  type SimpleTypeResolveContext,
} from '@vue/compiler-sfc'
import { enrichCompileDiagnostic } from '../../diagnostics/index.js'
import type { CompileDiagnostic, StaticDataResolver } from '../../types.js'
import { offsetToLineCol, parseScriptAst } from '../../utils/ast.js'
import { toCamelCase } from '../../utils/html.js'
import { extractDefineModelDefs } from '../macro-decl/define-model.js'
import { extractScriptGeneric } from '../parse.js'
import { withMacroTypeResolveSession, type BabelTypeNode, type FoundMacroCall } from './context.js'

export interface RequiredPropsInfo {
  propNames: string[]
  requiredPropNames: string[]
  typeDependencies: string[]
  callLine?: number
  callColumn?: number
}

export interface ValidateEntryRequiredPropsOptions {
  source: string
  filePath: string
  props?: Record<string, unknown>
  implicitProps?: readonly string[]
  resolver?: StaticDataResolver | null
  displayFile?: string
  routePath?: string
  pathsFileDisplay?: string
}

type TypeResolveScope = Parameters<typeof resolveTypeElements>[2]

interface CompilerSfcCachedNode {
  _ownerScope?: TypeResolveScope
  _resolvedReference?: BabelTypeNode
}

function getNodeOwnerScope(node: BabelTypeNode): TypeResolveScope {
  return (node as BabelTypeNode & CompilerSfcCachedNode)._ownerScope
}

function getNodeResolvedRef(node: BabelTypeNode): BabelTypeNode | undefined {
  return (node as BabelTypeNode & CompilerSfcCachedNode)._resolvedReference
}

function collectRequiredKeysForTypeNode(
  ctx: SimpleTypeResolveContext,
  rawNode: BabelTypeNode,
  inheritedScope: TypeResolveScope,
  visited: ReadonlySet<BabelTypeNode>,
): Set<string> {
  if (visited.has(rawNode)) return new Set()
  const nextVisited = new Set(visited)
  nextVisited.add(rawNode)

  const scope = getNodeOwnerScope(rawNode) ?? inheritedScope
  // Populate @vue/compiler-sfc's `_resolvedReference` & `_ownerScope` across local, imported, and re-exported types.
  const resolved = resolveTypeElements(ctx, rawNode, scope)

  if (
    rawNode.type === 'TSParenthesizedType' ||
    rawNode.type === 'TSTypeAliasDeclaration' ||
    rawNode.type === 'TSTypeAnnotation'
  ) {
    const inner = rawNode.typeAnnotation as BabelTypeNode
    return collectRequiredKeysForTypeNode(
      ctx,
      inner,
      getNodeOwnerScope(inner) ?? scope,
      nextVisited,
    )
  }

  const resolvedRef = rawNode.type === 'TSTypeReference' ? getNodeResolvedRef(rawNode) : undefined
  if (rawNode.type === 'TSTypeReference' && resolvedRef && !rawNode.typeParameters) {
    return collectRequiredKeysForTypeNode(
      ctx,
      resolvedRef,
      getNodeOwnerScope(resolvedRef) ?? scope,
      nextVisited,
    )
  }

  if (rawNode.type === 'TSUnionType' && rawNode.types.length > 0) {
    const branchSets = rawNode.types.map((branch) => {
      const bNode = branch as BabelTypeNode
      return collectRequiredKeysForTypeNode(
        ctx,
        bNode,
        getNodeOwnerScope(bNode) ?? scope,
        nextVisited,
      )
    })
    const first = branchSets[0] ?? new Set<string>()
    return new Set([...first].filter((name) => branchSets.every((set) => set.has(name))))
  }

  if (rawNode.type === 'TSIntersectionType' && rawNode.types.length > 0) {
    const merged = new Set<string>()
    for (const branch of rawNode.types) {
      const bNode = branch as BabelTypeNode
      for (const key of collectRequiredKeysForTypeNode(
        ctx,
        bNode,
        getNodeOwnerScope(bNode) ?? scope,
        nextVisited,
      )) {
        merged.add(key)
      }
    }
    return merged
  }

  const required = new Set<string>()
  for (const [name, propNode] of Object.entries(resolved.props)) {
    if (!propNode.optional) required.add(name)
  }
  return required
}

export function resolvePropsAndRequiredNames(
  ctx: SimpleTypeResolveContext,
  propsMacro: FoundMacroCall,
): { propNames: string[]; requiredPropNames: string[] } {
  const resolved = resolveTypeElements(ctx, propsMacro.typeNode)
  const propNames = Object.keys(resolved.props)
  const nonOptionalNames = collectRequiredKeysForTypeNode(
    ctx,
    propsMacro.typeNode,
    undefined,
    new Set(),
  )

  const requiredPropNames = propNames.filter(
    (name) =>
      nonOptionalNames.has(name) &&
      !propsMacro.defaultedPropNames.has(name) &&
      !propsMacro.defaultedPropNames.has(toCamelCase(name)),
  )
  return { propNames, requiredPropNames }
}

export function analyzeEntryRequiredProps(
  source: string,
  filePath: string,
  resolver?: StaticDataResolver | null,
): RequiredPropsInfo {
  const empty: RequiredPropsInfo = {
    propNames: [],
    requiredPropNames: [],
    typeDependencies: [],
  }

  const { descriptor, errors } = parseSfcRaw(source, { filename: filePath, pad: false })
  if (errors.length > 0 || descriptor.script || !descriptor.scriptSetup) {
    return empty
  }
  if (descriptor.scriptSetup.lang?.toLowerCase() !== 'ts') {
    return empty
  }

  const scriptContent = descriptor.scriptSetup.content
  const scriptLineOffset = descriptor.scriptSetup.loc.start.line - 1
  const scriptGeneric = extractScriptGeneric(descriptor.scriptSetup.attrs)

  let resolvedInfo: RequiredPropsInfo | null = null
  try {
    resolvedInfo = withMacroTypeResolveSession(
      { filePath, scriptContent, scriptLineOffset, scriptGeneric, resolver },
      (session) => {
        if (!session.propsMacro) return empty
        const macro = session.propsMacro
        if (
          'arguments' in macro.typeNode ||
          session.body.some(
            (stmt) =>
              (stmt.type === 'ExpressionStatement' &&
                stmt.expression.type === 'CallExpression' &&
                stmt.expression.callee.type === 'Identifier' &&
                stmt.expression.callee.name === 'defineProps' &&
                stmt.expression.arguments.length > 0) ||
              (stmt.type === 'VariableDeclaration' &&
                stmt.declarations[0]?.init?.type === 'CallExpression' &&
                stmt.declarations[0].init.callee.type === 'Identifier' &&
                stmt.declarations[0].init.callee.name === 'defineProps' &&
                stmt.declarations[0].init.arguments.length > 0),
          )
        ) {
          return empty
        }
        const { propNames, requiredPropNames } = session.runMacro(
          'defineProps',
          macro.callStart,
          () => resolvePropsAndRequiredNames(session.ctx, macro),
        )
        const pos = offsetToLineCol(scriptContent, macro.callStart)
        return {
          propNames,
          requiredPropNames,
          typeDependencies: session.getTypeDependencies(),
          callLine: scriptLineOffset + pos.line,
          callColumn: pos.column,
        }
      },
    )
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'SyntaxError') {
      return empty
    }
    throw err
  }

  const base: RequiredPropsInfo = resolvedInfo ?? {
    propNames: [],
    requiredPropNames: [],
    typeDependencies: [],
  }

  const parsedScript = parseScriptAst(scriptContent, false)
  if (!parsedScript.error) {
    const models = extractDefineModelDefs(parsedScript.program, scriptContent)
    for (const m of models) {
      if (!base.propNames.includes(m.propName)) base.propNames.push(m.propName)
      if (m.required && !base.requiredPropNames.includes(m.propName)) {
        base.requiredPropNames.push(m.propName)
        if (base.callLine === undefined) {
          const pos = offsetToLineCol(scriptContent, m.callStart)
          base.callLine = scriptLineOffset + pos.line
          base.callColumn = pos.column
        }
      }
    }
  }

  return base
}

function isPropProvided(
  propName: string,
  passedProps: Record<string, unknown> | undefined,
  implicitSet: ReadonlySet<string>,
): boolean {
  const camelName = toCamelCase(propName)
  if (implicitSet.has(propName) || implicitSet.has(camelName)) return true
  if (!passedProps) return false
  if (Object.hasOwn(passedProps, propName) && passedProps[propName] !== undefined) return true
  if (
    camelName !== propName &&
    Object.hasOwn(passedProps, camelName) &&
    passedProps[camelName] !== undefined
  ) {
    return true
  }
  return false
}

export function findMissingRequiredProps(
  requiredPropNames: readonly string[],
  passedProps?: Record<string, unknown>,
  implicitProps?: readonly string[],
): string[] {
  if (requiredPropNames.length === 0) return []
  const implicitSet = new Set<string>(implicitProps ?? [])
  return requiredPropNames.filter((name) => !isPropProvided(name, passedProps, implicitSet))
}

export function validateEntryRequiredProps(
  options: ValidateEntryRequiredPropsOptions,
): CompileDiagnostic[] {
  const info = analyzeEntryRequiredProps(options.source, options.filePath, options.resolver)
  const missing = findMissingRequiredProps(
    info.requiredPropNames,
    options.props,
    options.implicitProps,
  )
  if (missing.length === 0) return []

  const label = options.displayFile ?? options.filePath
  const pathsHint = options.pathsFileDisplay ? ` (from ${options.pathsFileDisplay})` : ''
  return missing.map((propName) =>
    enrichCompileDiagnostic(
      {
        code: 'MISSING_REQUIRED_PROP',
        severity: 'warn',
        file: options.filePath,
        ...(info.callLine !== undefined ? { line: info.callLine } : {}),
        ...(info.callColumn !== undefined ? { column: info.callColumn } : {}),
        message:
          options.routePath !== undefined
            ? `Required prop "${propName}" is missing for route "${options.routePath}" in ${label}${pathsHint}.`
            : `Required prop "${propName}" is missing in ${label}.`,
      },
      options.source,
    ),
  )
}
