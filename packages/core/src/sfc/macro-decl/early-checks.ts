import type {
  CallExpression,
  ImportDeclaration,
  Node,
  Program,
  VariableDeclarator,
} from 'oxc-parser'
import {
  classifyViteImportQuery,
  isStaticAssetPath,
  parseImportSpecifier,
} from '../../compiler/assets/index.js'
import {
  ALLOWED_COMPILE_TIME_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  getImportedSpecifierName,
} from '../../macros.js'
import {
  analyzeAstScope,
  extractFreeIdentifiers,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  parseJsExpression,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import { getModifierName, type TemplateDirectiveNode } from '../parse.js'

export type ScriptRaiseFn = (code: string, message: string, node: Node) => void

export const EXTRA_BANNED_VUE_APIS: Readonly<Record<string, string>> = {
  useSlots:
    'Unsupported `useSlots()`. Use compile-time `$slots.<name>` in `<template>` (e.g. `v-if="$slots.header"`) or pass explicit boolean props instead.',
  useAttrs:
    'Unsupported `useAttrs()`. Pass explicit props or rely on automatic single-root fallthrough attributes.',
  toRaw: 'Unsupported `toRaw()`. Read plain state values directly instead.',
  markRaw: 'Unsupported `markRaw()`. Store static/non-reactive values in plain `const` bindings.',
  customRef: 'Unsupported `customRef()`. Use `ref()` or `shallowRef()` instead.',
  triggerRef: 'Unsupported `triggerRef()`. Assign a new value to `ref.value` instead.',
  effectScope: 'Unsupported `effectScope()`. Stop individual `watch()` / `watchEffect()` handles.',
  getCurrentInstance:
    'Unsupported `getCurrentInstance()`. Pass data explicitly through props or `defineEmits()`.',
  h: 'Unsupported render function `h()`. Write markup declaratively inside `<template>`.',
}

export const VUE_INSTANCE_GLOBALS: ReadonlySet<string> = new Set([
  '$attrs',
  '$refs',
  '$el',
  '$parent',
  '$root',
])

const ALLOWED_NATIVE_MODEL_MODIFIERS = new Set(['trim', 'number', 'lazy'])

export function validateEarlyImportDeclaration(
  stmt: ImportDeclaration,
  raise: ScriptRaiseFn,
): void {
  const sourcePkg = stmt.source.value
  if (sourcePkg === '@vue-static-template/markdown') {
    raise(
      'UNSUPPORTED_VUE_IMPORT',
      "Cannot import Node-only `'@vue-static-template/markdown'` inside a `.vue` component. Call `getPages()` in a `.ts` static data module or `[param].paths.ts` and import the result.",
      stmt,
    )
    return
  }

  if (FRAMEWORK_MACRO_SOURCES.has(sourcePkg)) {
    for (const spec of stmt.specifiers) {
      if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue
      const importedName = getImportedSpecifierName(spec.imported)
      if (!ALLOWED_COMPILE_TIME_SYMBOLS.has(importedName)) {
        if (sourcePkg === '@vue-static-template/core/browser') continue
        raise(
          'UNSUPPORTED_VUE_IMPORT',
          `\`${importedName}\` from \`'${sourcePkg}'\` is not an allowed value import in \`.vue\` files (only reactive primitives such as \`ref\` / \`computed\` / \`watch\` and compile-time macros such as \`usePage\` / \`href\` / \`definePageMeta\` / \`useId\` / \`useTemplateRef\`).`,
          spec,
        )
      } else if (spec.local.name !== importedName) {
        raise(
          'NO_ALIASED_MACRO_IMPORT',
          `Aliased compile-time import \`${importedName} as ${spec.local.name}\` is not supported. Import \`${importedName}\` directly without an alias.`,
          spec,
        )
      }
    }
    return
  }

  const { cleanSpec, query } = parseImportSpecifier(sourcePkg)
  const queryClass = classifyViteImportQuery(query)
  if (sourcePkg.startsWith('virtual:') || (queryClass && 'unsupportedKey' in queryClass)) {
    const label = sourcePkg.startsWith('virtual:')
      ? `\`${sourcePkg}\``
      : `\`?${queryClass && 'unsupportedKey' in queryClass ? queryClass.unsupportedKey : ''}\``
    raise(
      'UNSUPPORTED_VITE_IMPORT',
      `Vite runtime import ${label} is not supported directly in \`<script setup lang="ts">\`. Move it into a local \`.ts\` module and import the helper function.`,
      stmt,
    )
    return
  }

  if (cleanSpec.toLowerCase().endsWith('.css') && !queryClass && stmt.specifiers.length > 0) {
    raise(
      'UNSUPPORTED_CSS_IMPORT',
      `Named or default CSS import \`${sourcePkg}\` is not supported (CSS Modules are disabled). Use side-effect \`import '${cleanSpec}'\` or append \`?raw\`, \`?url\`, or \`?inline\`.`,
      stmt,
    )
    return
  }

  const isAsset = (queryClass && 'mode' in queryClass) || isStaticAssetPath(cleanSpec)
  if (isAsset) {
    for (const s of stmt.specifiers) {
      if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
        const importedName = getImportedSpecifierName(s.imported)
        if (importedName !== 'default') {
          raise(
            'UNSUPPORTED_ASSET_NAMED_IMPORT',
            `Static asset / query import \`${sourcePkg}\` only provides a default export. Use \`import ${s.local.name} from '${sourcePkg}'\`.`,
            s,
          )
        }
      }
    }
  }
}

/**
 * Collect banned-API candidate calls whose callee resolves to a user binding
 * (a local declaration or an import from a non-framework module). Only unbound
 * globals (auto-import) and imports from `'vue'` / framework packages refer to
 * the real Vue API, so a local `const h = (x) => x * 2` must not be flagged.
 */
export function collectUserBoundCalls(
  program: Program,
  isCandidate: (name: string) => boolean,
): ReadonlySet<Node> {
  const out = new Set<Node>()
  const frameworkImports = new Set<string>()
  for (const stmt of program.body) {
    if (stmt.type !== 'ImportDeclaration') continue
    const src = stmt.source.value
    if (src !== 'vue' && !FRAMEWORK_MACRO_SOURCES.has(src)) continue
    for (const spec of stmt.specifiers) frameworkImports.add(spec.local.name)
  }
  const analysis = analyzeAstScope(program)
  walkScopedRuntimeAst(
    program,
    (node, _parent, _key, scope) => {
      if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier') return undefined
      const name = node.callee.name
      if (!isCandidate(name)) return undefined
      const owner = scope.find_owner(name)
      if (owner !== null && !(owner === analysis.rootScope && frameworkImports.has(name))) {
        out.add(node)
      }
      return undefined
    },
    analysis,
  )
  return out
}

export function validateDefinePropsBinding(decl: VariableDeclarator, raise: ScriptRaiseFn): void {
  const init = decl.init
  if (
    init?.type === 'CallExpression' &&
    init.callee.type === 'Identifier' &&
    init.callee.name === 'defineProps' &&
    decl.id.type === 'Identifier'
  ) {
    raise(
      'INVALID_DEFINE_PROPS',
      "Destructure `defineProps` using Vue 3.5 syntax instead of assigning to a variable, e.g. `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
      decl.id,
    )
  }
}

export function validateComputedAndTemplateRefCall(
  name: string,
  node: CallExpression,
  raise: ScriptRaiseFn,
): void {
  if (name === 'computed') {
    const arg = node.arguments[0]
    if (!arg || arg.type === 'ObjectExpression') {
      raise(
        'INVALID_COMPUTED',
        '`computed()` only accepts a single getter function, e.g. `computed(() => count.value * 2)`. Writable `computed({ get, set })` is not supported; use a getter plus a setter function.',
        node,
      )
    }
    return
  }
  if (name === 'useTemplateRef') {
    if (getStringLiteralValue(node.arguments[0]) === null) {
      raise(
        'INVALID_TEMPLATE_REF',
        "`useTemplateRef()` requires a static string literal, e.g. `useTemplateRef('box')`.",
        node,
      )
    }
  }
}

export function formatUndeclaredEmitMessage(calleeName: string, eventName: string): string {
  const key = /^[A-Za-z_$][\w$]*$/.test(eventName) ? eventName : `'${eventName}'`
  return `\`${calleeName}('${eventName}')\` emits event \`'${eventName}'\`, which is not declared by \`defineEmits\`. Declare it (e.g. \`const emit = defineEmits<{ ${key}: [] }>()\`) so the parent can bind \`@${eventName}\`.`
}

export function validateEmitUsageInScript(
  node: Node,
  parent: Node | null,
  key: string | null,
  emitVarName: string,
  isShadowed: boolean,
  raise: ScriptRaiseFn,
  isEventDeclared: (eventName: string) => boolean = () => true,
): void {
  if (isShadowed || node.type !== 'Identifier' || node.name !== emitVarName) return
  if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) return
  if (parent?.type === 'VariableDeclarator' && key === 'id') return
  if (parent?.type === 'CallExpression' && key === 'callee') {
    const emitted = getStringLiteralValue(parent.arguments[0])
    if (emitted === null) {
      raise(
        'INVALID_DEFINE_EMITS',
        `\`${emitVarName}()\` requires a static string-literal event name (e.g. \`${emitVarName}('change', value)\`). Dynamic event names are not supported.`,
        parent,
      )
    } else if (!isEventDeclared(emitted)) {
      raise('INVALID_DEFINE_EMITS', formatUndeclaredEmitMessage(emitVarName, emitted), parent)
    }
    return
  }
  raise(
    'INVALID_DEFINE_EMITS',
    `Cannot pass or alias \`${emitVarName}\` as a value; call it directly with a static event name (e.g. \`${emitVarName}('close')\`).`,
    node,
  )
}

export function findDisallowedInstanceGlobals(rawExpr: string): string[] {
  const hits = new Set<string>()
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    for (const id of extractFreeIdentifiers(rawExpr)) {
      if (VUE_INSTANCE_GLOBALS.has(id)) hits.add(id)
    }
    return [...hits]
  }
  const analysis = analyzeAstScope(parsed.expr)
  walkScopedRuntimeAst(
    parsed.expr,
    (node, parent, key, scope) => {
      if (node.type !== 'Identifier') return undefined
      if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
        return false
      }
      if (scope.find_owner(node.name) === null && VUE_INSTANCE_GLOBALS.has(node.name)) {
        hits.add(node.name)
      }
      return false
    },
    analysis,
  )
  return [...hits]
}

export function findDisallowedSlotCalls(rawExpr: string): string | null {
  if (!rawExpr.includes('$slots')) return null
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    return null
  }
  let found: string | null = null
  const shift = parsed.offsetShift
  const analysis = analyzeAstScope(parsed.expr)
  walkScopedRuntimeAst(
    parsed.expr,
    (node, _parent, _key, scope) => {
      if (found || node.type !== 'CallExpression') return false
      let target: Node = node.callee
      while (target.type === 'ChainExpression') target = target.expression
      while (target.type === 'MemberExpression') target = target.object
      if (
        target.type === 'Identifier' &&
        target.name === '$slots' &&
        scope.find_owner('$slots') === null
      ) {
        const start = Math.max(0, node.start - shift)
        const end = Math.max(start, node.end - shift)
        found = rawExpr.slice(start, end) || '$slots()'
        return false
      }
      return undefined
    },
    analysis,
  )
  return found
}

export function validateTemplateModelDirective(
  dir: TemplateDirectiveNode,
  tagName: string,
  raise: (code: string, message: string) => void,
): void {
  const isNative = /^[a-z]/.test(tagName) && !tagName.includes('-')
  if (isNative && dir.arg) {
    raise(
      'INVALID_V_MODEL',
      `Named \`v-model:${dir.arg.content}\` argument is not supported on native HTML element \`<${tagName}>\`.`,
    )
  }
  if (!dir.exp?.content.trim()) {
    raise('INVALID_V_MODEL', `\`v-model\` requires a ref identifier (e.g. \`v-model="value"\`).`)
  }
  if (isNative) {
    for (const mod of dir.modifiers) {
      const modName = getModifierName(mod)
      if (!ALLOWED_NATIVE_MODEL_MODIFIERS.has(modName)) {
        raise(
          'UNSUPPORTED_V_MODEL_MODIFIER',
          `Unsupported \`v-model\` modifier \`.${modName}\` on \`<${tagName}>\`. Supported modifiers: \`.trim\`, \`.number\`, \`.lazy\`.`,
        )
      }
    }
  }
}

export function validateTemplateForDirective(
  dir: TemplateDirectiveNode,
  raise: (code: string, message: string) => void,
): void {
  const raw = dir.exp?.content.trim() ?? ''
  if (!raw || !/\s+(?:in|of)\s+/.test(raw)) {
    raise(
      'INVALID_V_FOR',
      `Invalid \`v-for="${raw}"\` expression. Use \`v-for="item in items"\` or \`v-for="(item, index) in items"\`.`,
    )
  }
}
