import type { Node } from 'oxc-parser'
import { DISALLOWED_STATIC_MEMBER_PROPS } from '../../../codegen/helpers/pruning/watch.js'
import { FRAMEWORK_MACRO_SOURCES, getImportedSpecifierName } from '../../../macros.js'
import { computed, isRef, ref, shallowRef, toValue, unref } from '../../../runtime/reactivity.js'
import {
  analyzeAstScope,
  parseJsExpression,
  parseScriptAst,
  sliceNodeSource,
  stripTsExpressionForEval,
  unwrapTsExpr,
  walkRuntimeAst,
} from '../../../utils/ast.js'
import { BROWSER_SIDE_EFFECT_GLOBALS } from '../../../utils/expr.js'

type ProbeFunction = (...args: unknown[]) => unknown
const primitives = { ref, computed, shallowRef, unref, isRef, toValue }

// Only standalone state factories are eligible. Importing the containing module would
// execute its top-level code and retain arbitrary closures from the build environment.
export function isProbeExpression(
  node: Node,
  calls: ReadonlySet<string> = new Set(),
  sharedNames: ReadonlySet<string> = new Set(),
): boolean {
  let ok = true
  let fnDepth = 0
  walkRuntimeAst(node, {
    enter(n) {
      if (!ok) return false
      switch (n.type) {
        case 'ArrowFunctionExpression':
        case 'FunctionExpression':
        case 'FunctionDeclaration':
          ok = !n.async && !n.generator
          if (ok) fnDepth++
          break
        case 'CallExpression':
          ok = n.callee.type === 'Identifier' && calls.has(n.callee.name)
          break
        case 'Property':
          ok = n.kind === 'init' && !n.computed
          break
        case 'MemberExpression':
          ok =
            !n.computed &&
            n.property.type === 'Identifier' &&
            !DISALLOWED_STATIC_MEMBER_PROPS.has(n.property.name)
          break
        case 'AssignmentExpression':
        case 'UpdateExpression': {
          // Returned event handlers can update a local or module-shared ref; setup-time writes to
          // a module-shared ref would diverge between build-time probes and browser singletons.
          const target = n.type === 'AssignmentExpression' ? n.left : n.argument
          ok =
            calls.size > 0 &&
            target.type === 'MemberExpression' &&
            target.object.type === 'Identifier' &&
            !calls.has(target.object.name) &&
            !(fnDepth <= 1 && sharedNames.has(target.object.name)) &&
            !target.computed &&
            target.property.type === 'Identifier' &&
            target.property.name === 'value'
          break
        }
        case 'UnaryExpression':
          ok = n.operator !== 'delete'
          break
        case 'Identifier':
          ok =
            n.name !== 'process' &&
            n.name !== 'globalThis' &&
            !BROWSER_SIDE_EFFECT_GLOBALS.has(n.name)
          break
        case 'Literal':
        case 'ObjectExpression':
        case 'ArrayExpression':
        case 'ObjectPattern':
        case 'ArrayPattern':
        case 'AssignmentPattern':
        case 'RestElement':
        case 'SpreadElement':
        case 'ConditionalExpression':
        case 'LogicalExpression':
        case 'BinaryExpression':
        case 'TemplateLiteral':
        case 'TemplateElement':
        case 'ChainExpression':
        case 'BlockStatement':
        case 'ReturnStatement':
        case 'ExpressionStatement':
        case 'IfStatement':
        case 'VariableDeclaration':
        case 'VariableDeclarator':
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
        case 'TSNonNullExpression':
          break
        default:
          ok = false
      }
      return ok
    },
    leave(n) {
      if (
        n.type === 'ArrowFunctionExpression' ||
        n.type === 'FunctionExpression' ||
        n.type === 'FunctionDeclaration'
      ) {
        fnDepth = Math.max(0, fnDepth - 1)
      }
    },
  })
  return ok
}

export function collectProbeFunctions(source: string): Map<string, ProbeFunction> {
  const result = new Map<string, ProbeFunction>()
  const { program, error } = parseScriptAst(source)
  if (error) return result
  const imports = new Map<string, unknown>()
  for (const stmt of program.body) {
    if (
      stmt.type !== 'ImportDeclaration' ||
      stmt.importKind === 'type' ||
      !FRAMEWORK_MACRO_SOURCES.has(stmt.source.value)
    )
      continue
    for (const spec of stmt.specifiers) {
      if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue
      const name = getImportedSpecifierName(spec.imported)
      if (Object.hasOwn(primitives, name))
        imports.set(spec.local.name, primitives[name as keyof typeof primitives])
    }
  }
  const calls = new Set(imports.keys())
  // Preserve shared state initialized by a standalone top-level ref without
  // importing the module or evaluating any unrelated top-level statements.
  const shared = new Map<string, Node>()
  for (const stmt of program.body) {
    const decl = stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt
    if (decl?.type !== 'VariableDeclaration' || decl.kind !== 'const') continue
    for (const d of decl.declarations) {
      const init = unwrapTsExpr(d.init)
      if (
        d.id.type !== 'Identifier' ||
        init?.type !== 'CallExpression' ||
        init.callee.type !== 'Identifier'
      )
        continue
      const factory = imports.get(init.callee.name)
      if (factory === ref || factory === shallowRef) shared.set(d.id.name, init)
    }
  }

  const sharedNames = new Set(shared.keys())
  const add = (name: string, node: Node | null): void => {
    if (
      !node ||
      !['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type)
    )
      return
    try {
      const raw = sliceNodeSource(source, node)
      const code = stripTsExpressionForEval(raw, parseJsExpression(raw).expr)
      const { expr } = parseJsExpression(code)
      if (!isProbeExpression(expr, calls, sharedNames)) return
      const declarations: string[] = []
      for (const id of analyzeAstScope(expr).globals) {
        if (id === 'undefined' || imports.has(id)) continue
        const init = shared.get(id)
        if (!init) return
        const rawInit = sliceNodeSource(source, init)
        const initCode = stripTsExpressionForEval(rawInit, parseJsExpression(rawInit).expr)
        const parsed = parseJsExpression(initCode).expr
        if (!isProbeExpression(parsed, calls)) return
        for (const dep of analyzeAstScope(parsed).globals) {
          if (dep !== 'undefined' && !imports.has(dep)) return
        }
        declarations.push(`const ${id} = (${initCode});`)
      }
      const make = new Function(
        ...imports.keys(),
        `"use strict"; ${declarations.join('\n')} return (${code})`,
      )
      // Defer any shared ref initializers until this export is actually requested.
      let factory: ProbeFunction | undefined
      result.set(name, (...args) => {
        factory ??= make(...imports.values()) as ProbeFunction
        return factory(...args)
      })
    } catch {
      return
    }
  }
  for (const stmt of program.body) {
    if (stmt.type === 'ExportDefaultDeclaration') add('default', stmt.declaration)
    if (stmt.type !== 'ExportNamedDeclaration') continue
    const decl = stmt.declaration
    if (decl?.type === 'FunctionDeclaration' && decl.id) add(decl.id.name, decl)
    if (decl?.type === 'VariableDeclaration' && decl.kind === 'const') {
      for (const d of decl.declarations) {
        if (d.id.type === 'Identifier') add(d.id.name, unwrapTsExpr(d.init))
      }
    }
  }
  return result
}
