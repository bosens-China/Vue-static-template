import { VueStaticCompileError } from '../types.js'
import { parseScriptAst } from '../utils/ast.js'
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
  keepalive: '不支持 `<KeepAlive>`（无路由与 VDOM），状态保活请直接使用 `v-show`。',
  'keep-alive': '不支持 `<keep-alive>`（无路由与 VDOM），状态保活请直接使用 `v-show`。',
  transition: '不支持 `<Transition>`，请改用原生 CSS `transition` / `@starting-style`。',
  transitiongroup: '不支持 `<TransitionGroup>`，请改用原生 CSS `transition` 动画。',
  'transition-group': '不支持 `<transition-group>`，请改用原生 CSS `transition` 动画。',
  teleport: '不支持 `<Teleport>`，弹窗与浮层请改用原生 `<dialog>` 或 Popover API。',
  suspense: '不支持 `<Suspense>`，静态编译场景请直接展开或用动态 `v-if` 控制。',
  component: '不支持动态组件 `<component :is>`，请使用显式子组件加 `v-if` 分支。',
}

export function validateTemplate(sfc: ParsedSfc): void {
  if (!sfc.templateAst) {
    return
  }

  const file = sfc.filePath

  const raise = (code: string, message: string, loc?: AstLoc): never => {
    throw new VueStaticCompileError({
      code,
      message,
      file,
      line: loc?.start.line,
      column: loc?.start.column,
    })
  }

  const visitNodes = (nodes: TemplateChildNode[]): void => {
    for (const node of nodes) {
      if (node.type === NODE_TYPES.ELEMENT) {
        validateElement(node)
        visitNodes(node.children)
      }
    }
  }

  const validateElement = (el: TemplateElementNode): void => {
    const tagLower = el.tag.toLowerCase()
    if (tagLower in BANNED_BUILTIN_COMPONENTS) {
      const code = tagLower === 'component' ? 'NO_DYNAMIC_COMPONENT' : 'NO_BUILTIN_COMPONENT'
      raise(code, BANNED_BUILTIN_COMPONENTS[tagLower]!, el.loc)
    }

    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (prop.name === 'slot') {
          raise(
            'NO_V_SLOT_ALIAS',
            '不支持旧版 `slot="..."` 写法，请改用 `#插槽名`（例如 `<template #header>`）。',
            prop.loc,
          )
        }
        continue
      }

      validateDirective(prop)
    }
  }

  const validateDirective = (dir: TemplateDirectiveNode): void => {
    const rawName = dir.rawName ?? `v-${dir.name}`

    if (dir.name === 'text') {
      raise('NO_V_TEXT', '不支持 `v-text`，请统一使用文本插值 `{{ expr }}`。', dir.loc)
    }

    if (dir.name === 'memo') {
      raise('NO_V_MEMO', '不支持 `v-memo`（无虚拟 DOM 缓存机制）。', dir.loc)
    }

    if (dir.name === 'once') {
      raise('NO_V_ONCE', '不支持 `v-once`。静态数据默认在编译期展开，无需使用 `v-once`。', dir.loc)
    }

    if (!ALLOWED_DIRECTIVES.has(dir.name)) {
      raise(
        'NO_CUSTOM_DIRECTIVE',
        `不支持指令 \`${rawName}\`（禁止自定义指令及未收录内置指令）。`,
        dir.loc,
      )
    }

    if (dir.arg && !dir.arg.isStatic) {
      raise(
        'NO_DYNAMIC_DIRECTIVE_ARG',
        `不支持动态指令/事件参数 \`${rawName}\`，请使用静态属性名或事件名。`,
        dir.loc,
      )
    }

    if (dir.name === 'bind') {
      if (dir.arg && rawName.startsWith('v-bind:')) {
        raise(
          'NO_V_BIND_ALIAS',
          `不支持冗余写法 \`${rawName}\`，请改用简写 \`:${dir.arg.content}\`。`,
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
          `不支持冗余写法 \`${rawName}\`，请改用简写 \`#${slotName}\`。`,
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
          `不支持冗余写法 \`${rawName}\`，请改用简写 \`@${evt}="handler"\`。`,
          dir.loc,
        )
      }

      if (!dir.arg) {
        raise(
          'NO_V_ON_ALIAS',
          '不支持无事件名的 `v-on="obj"` 绑定，请显式使用 `@event="handler"`。',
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
            `不支持事件修饰符 \`.${modName}\`，当前仅支持 \`.prevent\`、\`.stop\`、\`.once\`。`,
            dir.loc,
          )
        }
      }

      const expText = dir.exp?.content.trim() ?? ''
      if (!expText) {
        raise(
          'INVALID_EVENT_HANDLER',
          `事件 \`@${eventName}\` 必须绑定具名处理函数，例如 \`@${eventName}="handleClick"\`。`,
          dir.loc,
        )
      }

      validateEventExpression(expText, eventName, dir.loc)
    }
  }

  const validateEventExpression = (expText: string, eventName: string, loc: AstLoc): void => {
    const parsed = parseScriptAst(expText, false)
    if (parsed.error) {
      raise(
        'INVALID_EVENT_HANDLER',
        `事件 \`@${eventName}="${expText}"\` 语法无效，请绑定具名函数名或函数调用。`,
        loc,
      )
      return
    }

    if (parsed.program.body.length !== 1) {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `事件 \`@${eventName}\` 不支持多语句内联表达式，请提取为具名函数（如 \`@${eventName}="handleAction"\`）。`,
        loc,
      )
      return
    }

    const stmt = parsed.program.body[0]!
    if (stmt.type !== 'ExpressionStatement') {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `事件 \`@${eventName}\` 仅支持具名函数或函数调用，请提取为具名处理函数。`,
        loc,
      )
      return
    }

    const expr = stmt.expression
    if (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') {
      raise(
        'NO_ANONYMOUS_EVENT_HANDLER',
        `事件 \`@${eventName}\` 禁止内联匿名箭头函数或函数表达式，请改用具名处理函数（如 \`@${eventName}="handleClick"\`）。`,
        loc,
      )
    }

    if (expr.type === 'AssignmentExpression' || expr.type === 'UpdateExpression') {
      raise(
        'NO_INLINE_EVENT_ASSIGNMENT',
        `事件 \`@${eventName}="${expText}"\` 禁止内联赋值或自增语句，请提取为具名函数（如 \`@${eventName}="handleAdd"\`）。`,
        loc,
      )
    }

    if (expr.type === 'Identifier' || expr.type === 'MemberExpression') {
      return
    }

    if (expr.type === 'CallExpression') {
      if (expr.callee.type === 'Identifier' || expr.callee.type === 'MemberExpression') {
        return
      }
      raise(
        'NO_ANONYMOUS_EVENT_HANDLER',
        `事件 \`@${eventName}\` 的调用目标必须是具名函数，不支持匿名函数调用。`,
        loc,
      )
    }

    raise(
      'NO_INLINE_EVENT_ASSIGNMENT',
      `事件 \`@${eventName}="${expText}"\` 仅支持绑定具名函数（\`@${eventName}="handler"\`）或具名函数调用（\`@${eventName}="handler(arg)"\`）。`,
      loc,
    )
  }

  visitNodes(sfc.templateAst.children)
}
