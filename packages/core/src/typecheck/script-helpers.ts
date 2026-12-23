import type { Node, Statement } from 'oxc-parser'
import { extractDefineModelDefs } from '../sfc/macro-decl/define-model.js'
import type { ParsedSfc } from '../sfc/parse.js'
import { unwrapTsExpr, walkAst } from '../utils/ast.js'
import { toCamelCase, toPascalCase } from '../utils/html.js'
import type { GenerateVirtualTsOptions, VirtualTsBuilder } from './types.js'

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
    modelPropParts.push(`${JSON.stringify(m.propName)}${opt}: ${valType}`)
    modelEmitParts.push(`${JSON.stringify(`onUpdate:${m.propName}`)}?: (value: ${valType}) => void`)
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
