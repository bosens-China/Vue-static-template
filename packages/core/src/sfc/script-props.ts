import type { CallExpression, ImportDeclaration, Node, Program } from 'oxc-parser'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../macros.js'
import { VueStaticCompileError, type PageMeta } from '../types.js'
import {
  collectBindingNames,
  getStringLiteralValue,
  offsetToLineCol,
  sliceNodeSource,
  walkAst,
} from '../utils/ast.js'
import { evaluateStaticExpression } from '../utils/expr.js'
import type { ParsedSfc } from './parse.js'
import type { AnalyzedScript, PropDefInfo } from './analyze-script.js'

export function extractTypePropNames(
  call: CallExpression,
  out: PropDefInfo[],
  knownStaticNames: Set<string>,
): void {
  const firstType = call.typeArguments?.params[0]
  if (firstType?.type === 'TSTypeLiteral') {
    for (const member of firstType.members) {
      if (member.type === 'TSPropertySignature' && member.key.type === 'Identifier') {
        const name = member.key.name
        if (!out.some((p) => p.propName === name)) {
          out.push({ propName: name, localName: name, defaultExpr: null })
          knownStaticNames.add(name)
        }
      }
    }
  }
}

export function extractDestructuredProps(
  id: Node,
  call: CallExpression,
  source: string,
  out: PropDefInfo[],
  knownStaticNames: Set<string>,
  sfc: ParsedSfc,
): void {
  if (id.type === 'ObjectPattern') {
    for (const prop of id.properties) {
      if (prop.type === 'RestElement') continue
      const propName =
        prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
      if (!propName) continue

      if (prop.value.type === 'Identifier') {
        out.push({ propName, localName: prop.value.name, defaultExpr: null })
        knownStaticNames.add(prop.value.name)
      } else if (prop.value.type === 'AssignmentPattern' && prop.value.left.type === 'Identifier') {
        out.push({
          propName,
          localName: prop.value.left.name,
          defaultExpr: sliceNodeSource(source, prop.value.right),
        })
        knownStaticNames.add(prop.value.left.name)
      }
    }
    return
  }

  if (id.type === 'Identifier') {
    const pos = offsetToLineCol(source, call.start)
    throw new VueStaticCompileError({
      code: 'INVALID_DEFINE_PROPS',
      message:
        "Destructure `defineProps` using Vue 3.5 syntax, e.g. `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
      file: sfc.filePath,
      line: sfc.scriptLineOffset + pos.line,
      column: pos.column,
    })
  }
}

export function extractEmitEventNames(call: CallExpression, out: string[]): void {
  const firstType = call.typeArguments?.params[0]
  if (firstType?.type === 'TSTypeLiteral') {
    for (const member of firstType.members) {
      if (member.type === 'TSPropertySignature') {
        const name =
          member.key.type === 'Identifier' ? member.key.name : getStringLiteralValue(member.key)
        if (name && !out.includes(name)) {
          out.push(name)
        }
      }
    }
  }
}

export function findReferencedIdentifiersInBrowserScript(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
): Set<string> {
  const refs = new Set<string>()
  if (!sfc.scriptAst) return refs

  const body = sfc.scriptAst.body
  for (const idx of analyzed.browserStatementIndices) {
    const stmt = body[idx]
    if (!stmt || stmt.type === 'ImportDeclaration') continue
    collectReferencedIds(stmt, new Set(), refs)
  }

  return refs
}

function collectReferencedIds(node: Node, locals: Set<string>, out: Set<string>): void {
  if (node.type === 'Identifier') {
    if (!locals.has(node.name)) out.add(node.name)
    return
  }

  if (node.type === 'MemberExpression') {
    collectReferencedIds(node.object, locals, out)
    if (node.computed) collectReferencedIds(node.property, locals, out)
    return
  }

  if (node.type === 'Property') {
    if (node.computed) collectReferencedIds(node.key, locals, out)
    collectReferencedIds(node.value, locals, out)
    return
  }

  if (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  ) {
    const inner = new Set(locals)
    if ('id' in node && node.id) inner.add(node.id.name)
    for (const p of node.params) collectBindingNames(p, inner)
    if (node.body) collectReferencedIds(node.body, inner, out)
    return
  }

  if (node.type === 'VariableDeclarator') {
    if (node.init) collectReferencedIds(node.init, locals, out)
    return
  }

  walkAst(node, (child, parent, key) => {
    if (child === node) return undefined
    if (
      key === 'typeAnnotation' ||
      key === 'typeParameters' ||
      key === 'typeArguments' ||
      key === 'returnType'
    ) {
      return false
    }
    if (parent === node) {
      collectReferencedIds(child, locals, out)
      return false
    }
    return false
  })
}

export function resolveStaticPropValues(
  analyzed: AnalyzedScript,
  passedProps: Record<string, unknown>,
  baseScope: Record<string, unknown>,
  file: string,
): Record<string, unknown> {
  const scope: Record<string, unknown> = { ...baseScope }
  for (const prop of analyzed.props) {
    if (prop.propName in passedProps && passedProps[prop.propName] !== undefined) {
      scope[prop.localName] = passedProps[prop.propName]
    } else if (prop.defaultExpr !== null) {
      scope[prop.localName] = evaluateStaticExpression(prop.defaultExpr, scope, file)
    } else {
      scope[prop.localName] = undefined
    }
  }
  return scope
}

export function extractPageMeta(call: CallExpression): PageMeta | undefined {
  const arg = call.arguments[0]
  if (!arg || arg.type !== 'ObjectExpression') return undefined

  const metaObj: PageMeta = {}
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (!key) continue

    if (key === 'meta' && prop.value.type === 'ObjectExpression') {
      const extra: Record<string, string> = {}
      for (const mp of prop.value.properties) {
        if (mp.type !== 'Property' || mp.computed) continue
        const mk = mp.key.type === 'Identifier' ? mp.key.name : getStringLiteralValue(mp.key)
        const mv = getStringLiteralValue(mp.value)
        if (mk && mv !== null) extra[mk] = mv
      }
      metaObj.meta = extra
    } else {
      const val = getStringLiteralValue(prop.value)
      if (val !== null) {
        if (key === 'title') metaObj.title = val
        else if (key === 'description') metaObj.description = val
        else if (key === 'lang') metaObj.lang = val
      }
    }
  }
  return metaObj
}

const SIGNAL_TRIGGER_APIS = new Set(['effect', 'watch', 'watchEffect', 'isRef', 'unref', 'toValue'])

export function isComposableName(name: string): boolean {
  return /^use[A-Z]/.test(name) && name !== 'useTemplateRef' && name !== 'useId'
}

export function hasComposableSpecifier(stmt: ImportDeclaration): boolean {
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportDefaultSpecifier' && isComposableName(s.local.name)) return true
    if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
      const imported = s.imported.type === 'Identifier' ? s.imported.name : s.imported.value
      if (isComposableName(imported) || isComposableName(s.local.name)) return true
    }
  }
  return false
}

export function detectSignalRuntimeUsage(
  ast: Program,
  result: AnalyzedScript,
  includedIndices?: ReadonlySet<number>,
): void {
  const topLevelRefCompStarts = new Set<number>()
  const importedSignalApis = new Set<string>()

  for (const stmt of ast.body) {
    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const src = stmt.source.value
      if (src === 'vue' || FRAMEWORK_MACRO_SOURCES.has(src)) {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
            const name = getImportedSpecifierName(spec.imported)
            if (SIGNAL_TRIGGER_APIS.has(name)) importedSignalApis.add(spec.local.name)
          }
        }
      }
      continue
    }
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length === 1) {
      const decl = stmt.declarations[0]!
      if (
        decl.id.type === 'Identifier' &&
        decl.init?.type === 'CallExpression' &&
        decl.init.callee.type === 'Identifier' &&
        (decl.init.callee.name === 'ref' || decl.init.callee.name === 'computed')
      ) {
        topLevelRefCompStarts.add(decl.init.start)
      }
    }
  }

  const visitRuntimeUsage = (node: Node): void => {
    if (node.type === 'ImportDeclaration') return
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
      const name = node.callee.name
      if (isComposableName(name)) {
        result.useSignalRuntime = true
      } else if (SIGNAL_TRIGGER_APIS.has(name)) {
        result.useSignalRuntime = true
        result.usedReactivityApis.add(name)
      } else if (name === 'ref' || name === 'computed') {
        result.usedReactivityApis.add(name)
        if (!topLevelRefCompStarts.has(node.start)) {
          result.useSignalRuntime = true
        }
      }
    } else if (node.type === 'Identifier' && importedSignalApis.has(node.name)) {
      result.useSignalRuntime = true
      result.usedReactivityApis.add(node.name)
    }

    if (node.type === 'MemberExpression') {
      visitRuntimeUsage(node.object)
      if (node.computed) visitRuntimeUsage(node.property)
      return
    }
    if (node.type === 'Property') {
      if (node.computed) visitRuntimeUsage(node.key)
      visitRuntimeUsage(node.value)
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
          if (item && typeof item === 'object' && 'type' in item) {
            visitRuntimeUsage(item as Node)
          }
        }
      } else if (v && typeof v === 'object' && 'type' in v) {
        visitRuntimeUsage(v as Node)
      }
    }
  }

  ast.body.forEach((stmt, index) => {
    if (includedIndices && !includedIndices.has(index)) return
    visitRuntimeUsage(stmt)
  })
}
