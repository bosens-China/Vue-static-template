import type { CallExpression, Node, ObjectExpression, Program } from 'oxc-parser'
import { getStringLiteralValue, sliceNodeSource, unwrapTsExpr, walkAst } from '../../utils/ast.js'
import { toCamelCase } from '../../utils/html.js'
import type { AnalyzedScript } from '../analyze-script.js'
import type { ScriptRaiseFn } from './early-checks.js'

export interface ModelDefInfo {
  localName: string
  propName: string
  emitEvent: string
  defaultExpr: string | null
  required: boolean
  statementIndex: number
  callStart: number
}

export type ParsedDefineModelCall =
  | {
      ok: true
      propName: string
      emitEvent: string
      defaultExpr: string | null
      required: boolean
    }
  | {
      ok: false
      message: string
      node: Node
    }

function isDefineModelCall(node: Node | null | undefined): node is CallExpression {
  return (
    node?.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'defineModel'
  )
}

function parseModelOptions(
  optsNode: ObjectExpression,
  source: string,
):
  | { ok: true; defaultExpr: string | null; required: boolean }
  | { ok: false; message: string; node: Node } {
  let defaultExpr: string | null = null
  let required = false

  for (const prop of optsNode.properties) {
    if (prop.type === 'SpreadElement') {
      return {
        ok: false,
        message: 'Spread properties are not supported in `defineModel()` options.',
        node: prop,
      }
    }
    if (prop.computed) {
      return {
        ok: false,
        message: 'Computed property keys are not supported in `defineModel()` options.',
        node: prop,
      }
    }
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (key === 'get' || key === 'set') {
      return {
        ok: false,
        message: `\`${key}\` transformer option in \`defineModel()\` is not supported. Use a \`computed()\` wrapper or transform the value in a handler instead.`,
        node: prop,
      }
    }
    if (key === 'default') {
      if (prop.kind !== 'init') {
        return {
          ok: false,
          message: '`default` option in `defineModel()` must be a plain value expression.',
          node: prop,
        }
      }
      defaultExpr = sliceNodeSource(source, prop.value)
    } else if (key === 'required') {
      const val = unwrapTsExpr(prop.value)
      if (val?.type === 'Literal' && typeof val.value === 'boolean') {
        required = val.value
      } else {
        return {
          ok: false,
          message:
            '`required` option in `defineModel()` must be a boolean literal (`true` or `false`).',
          node: prop,
        }
      }
    }
  }

  return { ok: true, defaultExpr, required }
}

export function parseDefineModelCall(call: CallExpression, source: string): ParsedDefineModelCall {
  if (call.arguments.length > 2) {
    return {
      ok: false,
      message:
        '`defineModel()` accepts at most two arguments: an optional string-literal name and an options object.',
      node: call,
    }
  }

  let propName = 'modelValue'
  let optsNode: ObjectExpression | null = null

  if (call.arguments.length === 1) {
    const arg0 = unwrapTsExpr(call.arguments[0])
    const strName = getStringLiteralValue(arg0)
    if (strName !== null) {
      if (!strName.trim()) {
        return {
          ok: false,
          message: '`defineModel()` model name must be a non-empty string literal.',
          node: call.arguments[0]!,
        }
      }
      propName = strName
    } else if (arg0?.type === 'ObjectExpression') {
      optsNode = arg0
    } else {
      return {
        ok: false,
        message:
          "`defineModel()` expects a static string-literal model name (e.g. `defineModel<boolean>('open')`) or an options object (e.g. `defineModel<string>({ default: 'hi' })`).",
        node: call.arguments[0]!,
      }
    }
  } else if (call.arguments.length === 2) {
    const arg0 = unwrapTsExpr(call.arguments[0])
    const strName = getStringLiteralValue(arg0)
    if (strName === null || !strName.trim()) {
      return {
        ok: false,
        message:
          "`defineModel()` requires a static non-empty string-literal model name as the first argument (e.g. `defineModel<boolean>('open', { default: false })`).",
        node: call.arguments[0]!,
      }
    }
    propName = strName
    const arg1 = unwrapTsExpr(call.arguments[1])
    if (arg1?.type !== 'ObjectExpression') {
      return {
        ok: false,
        message:
          '`defineModel()` second argument must be a static options object literal (e.g. `{ default: false, required: true }`).',
        node: call.arguments[1]!,
      }
    }
    optsNode = arg1
  }

  let defaultExpr: string | null = null
  let required = false
  if (optsNode) {
    const parsedOpts = parseModelOptions(optsNode, source)
    if (!parsedOpts.ok) return parsedOpts
    defaultExpr = parsedOpts.defaultExpr
    required = parsedOpts.required
  }

  return {
    ok: true,
    propName,
    emitEvent: `update:${propName}`,
    defaultExpr,
    required,
  }
}

export function validateDefineModelStatements(
  program: Program,
  source: string,
  raise: ScriptRaiseFn,
): void {
  const handledCalls = new Set<Node>()
  const seenCanonicalProps = new Set<string>()

  for (const stmt of program.body) {
    if (stmt.type !== 'VariableDeclaration') continue
    if (stmt.declarations.length > 1) {
      for (const decl of stmt.declarations) {
        const init = unwrapTsExpr(decl.init)
        if (isDefineModelCall(init)) handledCalls.add(init)
      }
      continue
    }
    const decl = stmt.declarations[0]!
    const init = unwrapTsExpr(decl.init)
    if (!isDefineModelCall(init)) continue
    handledCalls.add(init)

    if (decl.id.type === 'ArrayPattern') {
      raise(
        'INVALID_DEFINE_MODEL',
        'Array destructuring `const [model, modifiers] = defineModel()` is not supported. Bind the model ref directly: `const model = defineModel<string>()`.',
        decl.id,
      )
      continue
    }
    if (decl.id.type !== 'Identifier') {
      raise(
        'INVALID_DEFINE_MODEL',
        '`defineModel()` must be bound to a simple identifier, e.g. `const model = defineModel<string>()`.',
        decl.id,
      )
      continue
    }
    if (stmt.kind !== 'const') {
      raise(
        'INVALID_DEFINE_MODEL',
        '`defineModel()` must be declared with `const`, e.g. `const model = defineModel<string>()`.',
        stmt,
      )
      continue
    }

    const parsed = parseDefineModelCall(init, source)
    if (!parsed.ok) {
      raise('INVALID_DEFINE_MODEL', parsed.message, parsed.node)
      continue
    }

    const canonical = toCamelCase(parsed.propName)
    if (seenCanonicalProps.has(canonical)) {
      raise(
        'INVALID_DEFINE_MODEL',
        `Duplicate \`defineModel()\` for model prop \`${parsed.propName}\`. Each model prop can only be declared once per component.`,
        init,
      )
      continue
    }
    seenCanonicalProps.add(canonical)
  }

  walkAst(program, (node) => {
    if (isDefineModelCall(node) && !handledCalls.has(node)) {
      raise(
        'INVALID_DEFINE_MODEL',
        '`defineModel()` must be assigned to a top-level `const` binding, e.g. `const model = defineModel<string>()`.',
        node,
      )
    }
    return undefined
  })
}

export function extractDefineModelDefs(program: Program, source: string): ModelDefInfo[] {
  const out: ModelDefInfo[] = []
  const seen = new Set<string>()
  program.body.forEach((stmt, index) => {
    if (
      stmt.type !== 'VariableDeclaration' ||
      stmt.kind !== 'const' ||
      stmt.declarations.length !== 1
    ) {
      return
    }
    const decl = stmt.declarations[0]!
    if (decl.id.type !== 'Identifier') return
    const init = unwrapTsExpr(decl.init)
    if (!isDefineModelCall(init)) return
    const parsed = parseDefineModelCall(init, source)
    if (!parsed.ok) return
    const canonical = toCamelCase(parsed.propName)
    if (seen.has(canonical)) return
    seen.add(canonical)
    out.push({
      localName: decl.id.name,
      propName: parsed.propName,
      emitEvent: parsed.emitEvent,
      defaultExpr: parsed.defaultExpr,
      required: parsed.required,
      statementIndex: index,
      callStart: init.start,
    })
  })
  return out
}

export function tryRecordDefineModelDecl(params: {
  init: CallExpression
  declId: Node
  source: string
  statementIndex: number
  result: AnalyzedScript
}): boolean {
  const { init, declId, source, statementIndex, result } = params
  if (!isDefineModelCall(init) || declId.type !== 'Identifier') return false
  const parsed = parseDefineModelCall(init, source)
  if (!parsed.ok) return false

  result.models.set(declId.name, {
    localName: declId.name,
    propName: parsed.propName,
    emitEvent: parsed.emitEvent,
    defaultExpr: parsed.defaultExpr,
    required: parsed.required,
    statementIndex,
    callStart: init.start,
  })
  if (!result.emitEvents.includes(parsed.emitEvent)) {
    result.emitEvents.push(parsed.emitEvent)
  }
  result.reactiveVarNames.add(declId.name)
  result.browserStatementIndices.add(statementIndex)
  result.useSignalRuntime = true
  result.usedReactivityApis.add('useModel')
  return true
}

export function resolveStaticModelPropValues(
  models: ReadonlyMap<string, ModelDefInfo>,
  passedProps: Record<string, unknown>,
  scope: Record<string, unknown>,
): void {
  for (const model of models.values()) {
    const camelName = toCamelCase(model.propName)
    if (Object.hasOwn(passedProps, model.propName) && passedProps[model.propName] !== undefined) {
      scope[model.localName] = passedProps[model.propName]
    } else if (Object.hasOwn(passedProps, camelName) && passedProps[camelName] !== undefined) {
      scope[model.localName] = passedProps[camelName]
    }
  }
}
