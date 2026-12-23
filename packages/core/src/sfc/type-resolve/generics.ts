import { babelParse, type SimpleTypeResolveContext } from '@vue/compiler-sfc'
import type { Node } from 'oxc-parser'
import { parseScriptAst } from '../../utils/ast.js'

type BabelStatement = SimpleTypeResolveContext['ast'][number]
type BabelTypeAliasDecl = Extract<BabelStatement, { type: 'TSTypeAliasDeclaration' }>
type BabelTsType = BabelTypeAliasDecl['typeAnnotation']

interface RuntimeTypeParamNode {
  name?: string | { name?: string }
  constraint?: Node | null
}

interface RuntimeDeclareFunctionNode {
  type: string
  typeParameters?: {
    params?: RuntimeTypeParamNode[]
  } | null
}

function buildGenericProbeCode(scriptGeneric: string): string {
  return `declare function __VueStaticGeneric<${scriptGeneric}>(): void`
}

function stripSyntheticLocations(value: unknown): void {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) stripSyntheticLocations(item)
    return
  }
  const record = value as Record<string, unknown>
  if ('start' in record) delete record.start
  if ('end' in record) delete record.end
  if ('loc' in record) delete record.loc
  for (const key of Object.keys(record)) {
    stripSyntheticLocations(record[key])
  }
}

/**
 * Parse `<script setup lang="ts" generic="...">` parameter constraints via the
 * active compiler runtime parser (Oxc in Node, Babel-ESTree in Browser).
 */
export function parseGenericParamConstraints(
  scriptGeneric: string | undefined,
): Map<string, Node | null> {
  const constraints = new Map<string, Node | null>()
  if (!scriptGeneric) return constraints
  const parsed = parseScriptAst(buildGenericProbeCode(scriptGeneric), false)
  if (parsed.error) return constraints
  const first = parsed.program.body[0] as unknown as RuntimeDeclareFunctionNode | undefined
  if (!first || first.type !== 'TSDeclareFunction') return constraints
  const params = first.typeParameters?.params
  if (!Array.isArray(params)) return constraints
  for (const param of params) {
    const name = typeof param.name === 'string' ? param.name : param.name?.name
    if (name) constraints.set(name, param.constraint ?? null)
  }
  return constraints
}

/** Extract generic type parameter names declared on `<script setup generic="...">`. */
export function parseGenericParamNames(scriptGeneric: string | undefined): Set<string> {
  return new Set(parseGenericParamConstraints(scriptGeneric).keys())
}

/** Constraints such as `object` or `Record<string, unknown>` name no props, so they cannot describe `T`. */
function declaresNoMembers(type: BabelTsType | null | undefined): boolean {
  if (!type) return true
  if (type.type === 'TSTypeLiteral') return type.members.length === 0
  if (type.type === 'TSTypeReference') {
    const key = type.typeParameters?.params[0]
    return (
      type.typeName.type === 'Identifier' &&
      type.typeName.name === 'Record' &&
      key?.type === 'TSStringKeyword'
    )
  }
  return ['TSObjectKeyword', 'TSUnknownKeyword', 'TSAnyKeyword'].includes(type.type)
}

/**
 * Convert `<script setup lang="ts" generic="...">` type parameters into synthetic
 * Babel `TSTypeAliasDeclaration` statements so `@vue/compiler-sfc` resolves generic
 * references and `extends` constraints inside `defineProps` / `defineEmits`.
 * A parameter without known members falls back to its default, then to an empty object, so the
 * other half of `T & { ... }` still resolves. `soleTypeName` (a bare `defineProps<T>()`) stays
 * unknown instead: with nothing else to read props from, it must be reported.
 */
export function buildBabelGenericTypeAliases(
  scriptGeneric: string | undefined,
  soleTypeName?: string,
): BabelStatement[] {
  if (!scriptGeneric) return []
  let parsed: ReturnType<typeof babelParse>
  try {
    parsed = babelParse(buildGenericProbeCode(scriptGeneric), {
      sourceType: 'module',
      plugins: ['typescript'],
    })
  } catch {
    return []
  }

  const first = parsed.program.body[0]
  if (!first || first.type !== 'TSDeclareFunction') return []
  const typeParams = first.typeParameters
  if (!typeParams || typeParams.type !== 'TSTypeParameterDeclaration') return []

  const aliases: BabelStatement[] = []
  for (const param of typeParams.params) {
    const name = typeof param.name === 'string' ? param.name : ''
    if (!name) continue
    const memberless: BabelTsType =
      name === soleTypeName ? { type: 'TSUnknownKeyword' } : { type: 'TSTypeLiteral', members: [] }
    const resolved: BabelTsType =
      param.constraint && !declaresNoMembers(param.constraint)
        ? param.constraint
        : param.default && !declaresNoMembers(param.default)
          ? param.default
          : memberless
    stripSyntheticLocations(resolved)
    const alias: BabelTypeAliasDecl = {
      type: 'TSTypeAliasDeclaration',
      id: { type: 'Identifier', name },
      typeAnnotation: resolved,
    }
    aliases.push(alias)
  }
  return aliases
}
