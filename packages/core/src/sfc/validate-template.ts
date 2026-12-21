import { VueStaticCompileError, type CompileDiagnostic } from '../types.js'
import { parseScriptAst } from '../utils/ast.js'
import { toCamelCase } from '../utils/html.js'
import {
  findDisallowedInstanceGlobals,
  validateTemplateForDirective,
  validateTemplateModelDirective,
} from './macro-decl/early-checks.js'
import {
  extractArrowPatternBindings,
  parseTemplateForScope,
  validateTemplateEmitExpression,
} from './macro-decl/emit-events.js'
import {
  NODE_TYPES,
  getModifierName,
  type AstLoc,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from './parse.js'

const ALLOWED_DIRECTIVES = new Set([
  'bind',
  'on',
  'if',
  'else-if',
  'else',
  'for',
  'show',
  'html',
  'model',
  'slot',
])

const ALLOWED_EVENT_MODIFIERS = new Set(['prevent', 'stop', 'once'])

const BANNED_BUILTIN_COMPONENTS: Record<string, string> = {
  keepalive:
    'Unsupported `<KeepAlive>` (no SPA router or VDOM). Use `v-show` to preserve DOM state.',
  'keep-alive':
    'Unsupported `<keep-alive>` (no SPA router or VDOM). Use `v-show` to preserve DOM state.',
  transition:
    'Unsupported `<Transition>`. Use native CSS `transition` or `@starting-style` instead.',
  transitiongroup: 'Unsupported `<TransitionGroup>`. Use native CSS `transition` instead.',
  'transition-group': 'Unsupported `<transition-group>`. Use native CSS `transition` instead.',
  teleport: 'Unsupported `<Teleport>`. Use native `<dialog>` or the HTML Popover API instead.',
  suspense:
    'Unsupported `<Suspense>`. Render static content directly or toggle with `v-if` instead.',
  component:
    'Dynamic `<component :is>` is not supported. Use explicit child components with `v-if` branches.',
}

export function validateTemplate(
  sfc: ParsedSfc,
  onDiagnostic?: (diag: CompileDiagnostic) => void,
): void {
  if (!sfc.templateAst) {
    return
  }

  const file = sfc.filePath

  const raise = (code: string, message: string, loc?: AstLoc): void => {
    const err = new VueStaticCompileError(
      {
        code,
        message,
        file,
        line: loc?.start.line,
        column: loc?.start.column,
      },
      sfc.source,
    )
    if (onDiagnostic) {
      onDiagnostic({ ...err.diagnostic, severity: 'error' })
      return
    }
    throw err
  }

  let emitVarName: string | null = null
  if (sfc.scriptAst) {
    for (const stmt of sfc.scriptAst.body) {
      if (
        stmt.type === 'VariableDeclaration' &&
        stmt.declarations.length === 1 &&
        stmt.declarations[0]!.id.type === 'Identifier' &&
        stmt.declarations[0]!.init?.type === 'CallExpression' &&
        stmt.declarations[0]!.init.callee.type === 'Identifier' &&
        stmt.declarations[0]!.init.callee.name === 'defineEmits'
      ) {
        emitVarName = stmt.declarations[0]!.id.name
      }
    }
  }

  const checkNonEventExpr = (
    rawExpr: string,
    localVars: ReadonlySet<string>,
    loc: AstLoc,
  ): void => {
    for (const bad of findDisallowedInstanceGlobals(rawExpr)) {
      raise(
        'STATIC_EVAL_ERROR',
        `Vue instance property \`${bad}\` is not supported in templates.`,
        loc,
      )
    }
    validateTemplateEmitExpression({
      rawExpr,
      sfc,
      emitVarName,
      localVars,
      allowEmitCalls: false,
      raise: (code, msg) => raise(code, msg, loc),
    })
  }

  const visitNodes = (nodes: TemplateChildNode[], locals: ReadonlySet<string>): void => {
    for (const node of nodes) {
      if (node.type === NODE_TYPES.INTERPOLATION) {
        checkNonEventExpr(node.content.content, locals, node.loc)
      } else if (node.type === NODE_TYPES.ELEMENT) {
        const childLocals = validateElement(node, locals)
        visitNodes(node.children, childLocals)
      }
    }
  }

  const validateElement = (
    el: TemplateElementNode,
    parentLocals: ReadonlySet<string>,
  ): ReadonlySet<string> => {
    const tagLower = el.tag.toLowerCase()
    if (tagLower in BANNED_BUILTIN_COMPONENTS) {
      const code = tagLower === 'component' ? 'NO_DYNAMIC_COMPONENT' : 'NO_BUILTIN_COMPONENT'
      raise(code, BANNED_BUILTIN_COMPONENTS[tagLower]!, el.loc)
    }

    let elLocals = parentLocals
    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'for' && prop.exp?.content) {
        const parsedFor = parseTemplateForScope(prop.exp.content)
        if (parsedFor) {
          checkNonEventExpr(parsedFor.sourceExpr, parentLocals, prop.loc)
          if (parsedFor.bindings.size > 0) {
            elLocals = new Set([...elLocals, ...parsedFor.bindings])
          }
        }
      }
    }

    let childLocals = elLocals
    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (prop.name === 'slot') {
          raise(
            'NO_V_SLOT_ALIAS',
            'Legacy `slot="..."` attribute is not supported. Use `#name` shorthand (e.g. `<template #header>`).',
            prop.loc,
          )
        }
        continue
      }

      if (prop.name === 'slot' && prop.exp?.content) {
        const slotVars = extractArrowPatternBindings(prop.exp.content)
        if (slotVars.size > 0) childLocals = new Set([...childLocals, ...slotVars])
      }

      if (prop.name === 'model') {
        validateTemplateModelDirective(prop, el.tag, (code, msg) => raise(code, msg, prop.loc))
        if (prop.exp?.content) checkNonEventExpr(prop.exp.content, elLocals, prop.loc)
      } else if (prop.name === 'for') {
        validateTemplateForDirective(prop, (code, msg) => raise(code, msg, prop.loc))
      } else if (prop.name !== 'on' && prop.name !== 'slot') {
        const exprText =
          prop.exp?.content ||
          (prop.name === 'bind' && prop.arg?.isStatic ? toCamelCase(prop.arg.content) : '')
        if (exprText) checkNonEventExpr(exprText, elLocals, prop.loc)
      }
      validateDirective(prop, elLocals)
    }
    return childLocals
  }

  const validateDirective = (dir: TemplateDirectiveNode, localVars: ReadonlySet<string>): void => {
    const rawName = dir.rawName ?? `v-${dir.name}`

    if (dir.name === 'text') {
      raise(
        'NO_V_TEXT',
        'Unsupported `v-text`. Use mustache interpolation `{{ expr }}` instead.',
        dir.loc,
      )
      return
    }

    if (dir.name === 'memo') {
      raise('NO_V_MEMO', 'Unsupported `v-memo` (no VDOM memoization).', dir.loc)
      return
    }

    if (dir.name === 'once') {
      raise(
        'NO_V_ONCE',
        'Unsupported `v-once`. Static data is expanded at compile time automatically.',
        dir.loc,
      )
      return
    }

    if (!ALLOWED_DIRECTIVES.has(dir.name)) {
      raise(
        'NO_CUSTOM_DIRECTIVE',
        `Unsupported directive \`${rawName}\` (custom and unlisted directives are not supported).`,
        dir.loc,
      )
      return
    }

    if (dir.arg && !dir.arg.isStatic) {
      raise(
        'NO_DYNAMIC_DIRECTIVE_ARG',
        `Dynamic directive or event argument \`${rawName}\` is not supported. Use a static attribute or event name.`,
        dir.loc,
      )
    }

    if (dir.name === 'bind') {
      if (dir.arg && rawName.startsWith('v-bind:')) {
        raise(
          'NO_V_BIND_ALIAS',
          `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`:${dir.arg.content}\` instead.`,
          dir.loc,
        )
      }
      return
    }

    if (dir.name === 'slot') {
      if (rawName.startsWith('v-slot')) {
        const slotName = dir.arg ? dir.arg.content : 'default'
        raise(
          'NO_V_SLOT_ALIAS',
          `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`#${slotName}\` instead.`,
          dir.loc,
        )
      }
      return
    }

    if (dir.name === 'on') {
      if (rawName.startsWith('v-on')) {
        const evt = dir.arg ? dir.arg.content : 'click'
        raise(
          'NO_V_ON_ALIAS',
          `Redundant \`${rawName}\` syntax is not supported. Use shorthand \`@${evt}="handler"\` instead.`,
          dir.loc,
        )
      }

      if (!dir.arg) {
        raise(
          'NO_V_ON_ALIAS',
          'Object syntax `v-on="obj"` is not supported. Bind explicit events with `@event="handler"`.',
          dir.loc,
        )
        return
      }

      const eventName = dir.arg.content

      for (const mod of dir.modifiers) {
        const modName = getModifierName(mod)
        if (!ALLOWED_EVENT_MODIFIERS.has(modName)) {
          raise(
            'UNSUPPORTED_EVENT_MODIFIER',
            `Unsupported event modifier \`.${modName}\`. Supported modifiers: \`.prevent\`, \`.stop\`, \`.once\`.`,
            dir.loc,
          )
        }
      }

      if (!dir.exp?.content.trim()) {
        raise(
          'INVALID_EVENT_HANDLER',
          `Event \`@${eventName}\` must bind a named handler, e.g. \`@${eventName}="handleClick"\`.`,
          dir.loc,
        )
        return
      }

      validateEventExpression(dir.exp.content.trim(), eventName, dir.loc, localVars)
    }
  }

  const validateEventExpression = (
    expText: string,
    eventName: string,
    loc: AstLoc,
    localVars: ReadonlySet<string>,
  ): void => {
    const parsed = parseScriptAst(expText, false)
    if (parsed.error) {
      raise(
        'INVALID_EVENT_HANDLER',
        `Invalid syntax in \`@${eventName}="${expText}"\`. Bind a named handler or function call.`,
        loc,
      )
      return
    }

    if (parsed.program.body.length !== 1) {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `Multi-statement inline expressions are not supported in \`@${eventName}\`. Extract a named handler or parameterized call (e.g. \`@${eventName}="handleAction"\` or \`@${eventName}="selectTab(item.id)"\`).`,
        loc,
      )
      return
    }

    const stmt = parsed.program.body[0]!
    if (stmt.type !== 'ExpressionStatement') {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `Event \`@${eventName}\` only supports a named handler or function call.`,
        loc,
      )
      return
    }

    const expr = stmt.expression
    if (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') {
      raise(
        'NO_ANONYMOUS_EVENT_HANDLER',
        `Inline arrow or function expressions are not supported in \`@${eventName}\`. Use a named handler or parameterized call (e.g. \`@${eventName}="handleClick"\` or \`@${eventName}="selectTab(item.id)"\`).`,
        loc,
      )
      return
    }

    if (expr.type === 'AssignmentExpression' || expr.type === 'UpdateExpression') {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `Inline assignment or update in \`@${eventName}="${expText}"\` is not supported. Extract a named handler or parameterized call (e.g. \`@${eventName}="handleAdd"\` or \`@${eventName}="selectTab(item.id)"\`).`,
        loc,
      )
      return
    }

    if (expr.type === 'Identifier' || expr.type === 'MemberExpression') {
      validateTemplateEmitExpression({
        rawExpr: expText,
        sfc,
        emitVarName,
        localVars,
        allowEmitCalls: true,
        eventName,
        raise: (code, msg) => raise(code, msg, loc),
      })
      return
    }

    if (expr.type === 'CallExpression') {
      if (expr.callee.type === 'Identifier' || expr.callee.type === 'MemberExpression') {
        validateTemplateEmitExpression({
          rawExpr: expText,
          sfc,
          emitVarName,
          localVars,
          allowEmitCalls: true,
          eventName,
          raise: (code, msg) => raise(code, msg, loc),
        })
        return
      }
      raise(
        'NO_ANONYMOUS_EVENT_HANDLER',
        `Event \`@${eventName}\` must invoke a named function (anonymous calls are not supported).`,
        loc,
      )
      return
    }

    raise(
      'NO_INLINE_EVENT_ASSIGNMENT',
      `Event \`@${eventName}="${expText}"\` only supports a named handler (\`@${eventName}="handler"\`) or a named call (\`@${eventName}="handler(arg)"\`).`,
      loc,
    )
  }

  visitNodes(sfc.templateAst.children, new Set())
}
