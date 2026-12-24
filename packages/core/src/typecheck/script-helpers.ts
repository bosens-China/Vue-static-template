import type { ImportDeclaration, Node, Statement } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import { extractDefineModelDefs } from '../sfc/macro-decl/define-model.js'
import type { ParsedSfc } from '../sfc/parse.js'
import { collectBindingNames, unwrapTsExpr, walkAst } from '../utils/ast.js'
import { toCamelCase, toPascalCase } from '../utils/html.js'
import type { GenerateVirtualTsOptions, VirtualTsBuilder } from './types.js'

export interface ExposedPropEntry {
  localName: string
  propKey: string
}

export function buildExposedProps(
  propNames: readonly string[],
  declaredVars: ReadonlySet<string>,
): ExposedPropEntry[] {
  const exposed: ExposedPropEntry[] = []
  for (const p of propNames) {
    const camel = toCamelCase(p)
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(p) && !declaredVars.has(p)) {
      exposed.push({ localName: p, propKey: p })
    }
    if (
      camel &&
      camel !== p &&
      /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(camel) &&
      !declaredVars.has(camel)
    ) {
      exposed.push({ localName: camel, propKey: p })
    }
  }
  return exposed
}

export function appendSliceWithRewrite(
  builder: VirtualTsBuilder,
  script: string,
  baseOffset: number,
  stmtStart: number,
  stmtEnd: number,
  sourceNode: { start: number; end: number; value: string } | null,
  options: GenerateVirtualTsOptions,
): void {
  const rewritten = sourceNode ? rewriteImportSpecifier(sourceNode.value, options) : null
  if (sourceNode && rewritten !== null && rewritten !== sourceNode.value) {
    appendScriptSlice(builder, script, baseOffset, stmtStart, sourceNode.start)
    builder.append(JSON.stringify(rewritten))
    appendScriptSlice(builder, script, baseOffset, sourceNode.end, stmtEnd)
  } else {
    appendScriptSlice(builder, script, baseOffset, stmtStart, stmtEnd)
  }
}

export function getScriptBaseOffset(sfc: ParsedSfc): number {
  if (sfc.scriptStartOffset !== undefined) return sfc.scriptStartOffset
  if (sfc.scriptLineOffset <= 0) return 0
  let line = 0
  let idx = 0
  while (idx < sfc.source.length && line < sfc.scriptLineOffset) {
    if (sfc.source.charCodeAt(idx) === 10) line++
    idx++
  }
  return idx
}

export function appendScriptSlice(
  builder: VirtualTsBuilder,
  scriptContent: string,
  baseOffset: number,
  start: number,
  end: number,
): void {
  if (end <= start) return
  builder.appendMapped(
    scriptContent.slice(start, end),
    baseOffset + start,
    baseOffset + end,
    'script',
  )
}

export function rewriteImportSpecifier(
  specifier: string,
  options: GenerateVirtualTsOptions,
): string | null {
  if (specifier.endsWith('.vue')) {
    return options.resolveVueImport?.(specifier) ?? null
  }
  return options.rebaseImport?.(specifier) ?? null
}

export function registerComponentName(map: Map<string, string>, localName: string): void {
  map.set(localName, localName)
  map.set(toPascalCase(localName), localName)
}

export function collectImportedComponents(
  stmt: ImportDeclaration,
  componentBindings: Map<string, string>,
): void {
  if (stmt.importKind === 'type') return
  const specSrc = stmt.source.value
  const isFramework = specSrc === 'vue' || FRAMEWORK_MACRO_SOURCES.has(specSrc)
  for (const spec of stmt.specifiers) {
    if (spec.type === 'ImportSpecifier' && spec.importKind === 'type') continue
    const localName = spec.local.name
    if (specSrc.endsWith('.vue')) {
      const isDefault =
        spec.type === 'ImportDefaultSpecifier' ||
        (spec.type === 'ImportSpecifier' && getImportedSpecifierName(spec.imported) === 'default')
      if (isDefault) registerComponentName(componentBindings, localName)
    } else if (!isFramework && /^[A-Z]/.test(localName)) {
      registerComponentName(componentBindings, localName)
    }
  }
}

export function collectDefaultedPropKeys(id: Node): string[] {
  if (id.type !== 'ObjectPattern') return []
  const out: string[] = []
  for (const prop of id.properties) {
    if (prop.type === 'RestElement' || prop.computed) continue
    if (prop.value.type !== 'AssignmentPattern') continue
    const key =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal' &&
            (typeof prop.key.value === 'string' || typeof prop.key.value === 'number')
          ? String(prop.key.value)
          : null
    if (key) out.push(key)
  }
  return out
}

/** Raw source of the first type argument of a `macro<...>()` call, if `node` is that call. */
export function readMacroTypeArg(
  node: ReturnType<typeof unwrapTsExpr>,
  macro: string,
  script: string,
): string | null {
  if (node?.type !== 'CallExpression' || node.callee.type !== 'Identifier') return null
  if (node.callee.name !== macro) return null
  const firstArg = node.typeArguments?.params[0]
  return firstArg ? script.slice(firstArg.start, firstArg.end) : null
}

function rootTypeIdent(node: Node | null | undefined): string | null {
  if (!node) return null
  if (node.type === 'Identifier') return node.name
  if (node.type === 'TSQualifiedName') return rootTypeIdent(node.left)
  if (node.type === 'MemberExpression') return rootTypeIdent(node.object)
  return null
}

function collectTypeDeclRefs(node: Node): Set<string> {
  const refs = new Set<string>()
  walkAst(node, (inner) => {
    let name: string | null = null
    if (inner.type === 'TSTypeReference') name = rootTypeIdent(inner.typeName)
    else if (inner.type === 'TSTypeQuery') name = rootTypeIdent(inner.exprName)
    else if (inner.type === 'TSInterfaceHeritage') name = rootTypeIdent(inner.expression)
    else if (inner.type === 'TSPropertySignature' && inner.computed) name = rootTypeIdent(inner.key)
    if (name) refs.add(name)
    return undefined
  })
  return refs
}

/**
 * Top-level type aliases / interfaces that can live at module scope of the
 * virtual file (so `export type` stays importable, also from generic SFCs):
 * they must not reference generic params, setup-local values (`typeof x`,
 * computed keys) or other local types that cannot be hoisted.
 */
export function collectHoistableTypeDecls(
  body: readonly Statement[],
  genericNames: ReadonlySet<string>,
): Set<number> {
  const localValues = new Set<string>()
  const localTypes = new Map<string, number>()
  const candidates = new Map<number, Set<string>>()
  const fixed = new Set<number>()
  body.forEach((stmt, idx) => {
    const inner = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt
    if (!inner) return
    if (inner.type === 'VariableDeclaration') {
      for (const d of inner.declarations) collectBindingNames(d.id, localValues)
    } else if (
      (inner.type === 'FunctionDeclaration' || inner.type === 'ClassDeclaration') &&
      inner.id
    ) {
      localValues.add(inner.id.name)
    } else if (inner.type === 'TSEnumDeclaration') {
      localTypes.set(inner.id.name, idx)
      // Exported enums of non-generic SFCs are hoisted by `isTopLevelTypeExport()`.
      if (genericNames.size === 0 && stmt.type === 'ExportNamedDeclaration') fixed.add(idx)
    } else if (inner.type === 'TSTypeAliasDeclaration' || inner.type === 'TSInterfaceDeclaration') {
      localTypes.set(inner.id.name, idx)
      candidates.set(idx, collectTypeDeclRefs(inner))
    }
  })
  const hoistable = new Set(candidates.keys())
  let changed = true
  while (changed) {
    changed = false
    for (const [idx, refs] of candidates) {
      if (!hoistable.has(idx)) continue
      for (const ref of refs) {
        const typeIdx = localTypes.get(ref)
        const blocked =
          genericNames.has(ref) ||
          (localValues.has(ref) && typeIdx === undefined) ||
          (typeIdx !== undefined &&
            typeIdx !== idx &&
            !hoistable.has(typeIdx) &&
            !fixed.has(typeIdx))
        if (blocked) {
          hoistable.delete(idx)
          changed = true
          break
        }
      }
    }
  }
  return hoistable
}

export function isTopLevelTypeExport(stmt: Statement): boolean {
  if (stmt.type === 'ExportAllDeclaration') {
    return stmt.exportKind === 'type'
  }
  if (stmt.type !== 'ExportNamedDeclaration') return false
  if (stmt.exportKind === 'type') return true
  const decl = stmt.declaration
  return (
    decl?.type === 'TSTypeAliasDeclaration' ||
    decl?.type === 'TSInterfaceDeclaration' ||
    decl?.type === 'TSEnumDeclaration'
  )
}

export function findStaticImportExpression(
  stmt: Statement,
): { start: number; end: number; value: string } | null {
  let found: { start: number; end: number; value: string } | null = null
  walkAst(stmt, (node) => {
    if (found) return false
    if (
      node.type === 'ImportExpression' &&
      node.source.type === 'Literal' &&
      typeof node.source.value === 'string'
    ) {
      found = { start: node.source.start, end: node.source.end, value: node.source.value }
      return false
    }
    return undefined
  })
  return found
}

export function collectDeclReferencedNames(sfc: ParsedSfc): Set<string> {
  const used = new Set<string>()
  if (!sfc.scriptAst) return used
  for (const stmt of sfc.scriptAst.body) {
    if (stmt.type === 'ImportDeclaration') continue
    if (
      stmt.type === 'TSTypeAliasDeclaration' ||
      stmt.type === 'TSInterfaceDeclaration' ||
      stmt.type === 'TSEnumDeclaration' ||
      (stmt.type === 'ExportNamedDeclaration' && isTopLevelTypeExport(stmt))
    ) {
      walkAst(stmt, (node) => {
        if (node.type === 'Identifier') used.add(node.name)
        return undefined
      })
      continue
    }
    walkAst(stmt, (node) => {
      if (
        node.type === 'CallExpression' &&
        node.callee.type === 'Identifier' &&
        (node.callee.name === 'defineProps' ||
          node.callee.name === 'defineEmits' ||
          node.callee.name === 'defineModel' ||
          node.callee.name === 'defineSlots') &&
        node.typeArguments
      ) {
        walkAst(node.typeArguments, (inner) => {
          if (inner.type === 'Identifier') used.add(inner.name)
          return undefined
        })
      }
      return undefined
    })
  }
  return used
}

export function buildComponentTypeExprs(params: {
  sfc: ParsedSfc
  script: string
  propsRawType: string | null
  emitsRawType: string | null
  defaultedPropKeys: ReadonlySet<string>
  emitEvents: readonly string[]
  declarationOnly?: boolean
  helperPrefix: string
}): { propsTypeExpr: string; emitsTypeExpr: string; hasModels: boolean } {
  const {
    sfc,
    script,
    propsRawType,
    emitsRawType,
    defaultedPropKeys,
    emitEvents,
    declarationOnly,
    helperPrefix,
  } = params
  const modelDefs = sfc.scriptAst ? extractDefineModelDefs(sfc.scriptAst, script) : []
  const modelPropParts: string[] = []
  const modelEmitParts: string[] = []

  for (const m of modelDefs) {
    let valType = declarationOnly ? 'unknown' : `${helperPrefix}__VstUnwrap<typeof ${m.localName}>`
    if (declarationOnly && sfc.scriptAst) {
      for (const stmt of sfc.scriptAst.body) {
        if (stmt.type !== 'VariableDeclaration') continue
        for (const decl of stmt.declarations) {
          const init = unwrapTsExpr(decl.init)
          if (
            decl.id.type === 'Identifier' &&
            decl.id.name === m.localName &&
            init?.type === 'CallExpression' &&
            init.typeArguments?.params[0]
          ) {
            valType = script.slice(
              init.typeArguments.params[0].start,
              init.typeArguments.params[0].end,
            )
          }
        }
      }
    }
    const opt = m.required ? '' : '?'
    const propKey = toCamelCase(m.propName)
    modelPropParts.push(`${JSON.stringify(propKey)}${opt}: ${valType}`)
    modelEmitParts.push(`${JSON.stringify(`onUpdate:${propKey}`)}?: (__vstVal: ${valType}) => void`)
  }

  let propsTypeExpr = propsRawType ?? '{}'
  if (propsRawType && defaultedPropKeys.size > 0) {
    const keyUnion = [...defaultedPropKeys].map((k) => JSON.stringify(k)).join(' | ')
    propsTypeExpr = `(Omit<${propsRawType}, ${keyUnion}> & Partial<Pick<${propsRawType}, ${keyUnion}>>)`
  }
  if (modelPropParts.length > 0) {
    propsTypeExpr =
      propsRawType || defaultedPropKeys.size > 0
        ? `(${propsTypeExpr} & { ${modelPropParts.join('; ')} })`
        : `{ ${modelPropParts.join('; ')} }`
  }

  let emitsTypeExpr = '{}'
  if (emitsRawType) {
    const fallbackEvents =
      emitEvents.length > 0
        ? `{ ${emitEvents
            .map((evt) => {
              const camelEvt = toCamelCase(evt)
              const propKey = `on${camelEvt.charAt(0).toUpperCase()}${camelEvt.slice(1)}`
              return `${JSON.stringify(propKey)}?: ${helperPrefix}__VstEventHandler`
            })
            .join('; ')} }`
        : '{}'
    emitsTypeExpr = `${helperPrefix}__VstEmitsToProps<${emitsRawType}, ${fallbackEvents}>`
  }
  if (modelEmitParts.length > 0) {
    const mObj = `{ ${modelEmitParts.join('; ')} }`
    emitsTypeExpr = emitsRawType ? `(${emitsTypeExpr} & ${mObj})` : mObj
  }

  return { propsTypeExpr, emitsTypeExpr, hasModels: modelDefs.length > 0 }
}
