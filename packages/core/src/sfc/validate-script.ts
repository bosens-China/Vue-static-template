import type { Node } from 'oxc-parser'
import {
  ALLOWED_COMPILE_TIME_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  getImportedSpecifierName,
} from '../macros.js'
import { VueStaticCompileError } from '../types.js'
import { offsetToLineCol, walkAst } from '../utils/ast.js'
import type { ParsedSfc } from './parse.js'

const SINGLE_DECLARATOR_MACROS = new Set([
  'ref',
  'computed',
  'useId',
  'useTemplateRef',
  'defineProps',
  'defineEmits',
  'defineSlots',
  'definePageMeta',
])

function unwrapTsExpr(node: Node | null | undefined): Node | null {
  let cur: Node | null | undefined = node
  while (
    cur &&
    (cur.type === 'TSAsExpression' ||
      cur.type === 'TSSatisfiesExpression' ||
      cur.type === 'TSNonNullExpression' ||
      cur.type === 'TSTypeAssertion')
  ) {
    cur = cur.expression
  }
  return cur ?? null
}

const BANNED_LIFECYCLES = new Set([
  'onMounted',
  'onBeforeMount',
  'onUpdated',
  'onBeforeUpdate',
  'onUnmounted',
  'onBeforeUnmount',
  'onActivated',
  'onDeactivated',
  'onErrorCaptured',
  'onRenderTracked',
  'onRenderTriggered',
  'onServerPrefetch',
])

const BANNED_REACTIVITY_APIS: Record<string, string> = {
  reactive: 'Unsupported `reactive()`. Use explicit `ref()` for lightweight reactive state.',
  shallowRef: 'Unsupported `shallowRef()`. Use `ref()` instead.',
  shallowReactive: 'Unsupported `shallowReactive()`. Use `ref()` instead.',
  readonly: 'Unsupported `readonly()`. Declare static values with `const` instead.',
  shallowReadonly: 'Unsupported `shallowReadonly()`. Declare static values with `const` instead.',
  toRefs: 'Unsupported `toRefs()`. Use `ref()` or Vue 3.5 `defineProps` destructuring instead.',
  toRef: 'Unsupported `toRef()`. Use `ref()` or Vue 3.5 `defineProps` destructuring instead.',
  watchPostEffect: 'Unsupported `watchPostEffect()`. Use `watchEffect()` or `watch()` instead.',
  watchSyncEffect: 'Unsupported `watchSyncEffect()`. Use `watchEffect()` or `watch()` instead.',
  provide: 'Unsupported `provide()`. Pass data explicitly through component props.',
  inject: 'Unsupported `inject()`. Receive data explicitly through component props.',
  defineComponent: 'Unsupported `defineComponent()`. Use `<script setup lang="ts">` directly.',
  defineAsyncComponent:
    'Unsupported `defineAsyncComponent()`. Import child components statically with `import`.',
  defineOptions:
    'Unsupported `defineOptions()`. Use `definePageMeta()` for page metadata or standard attributes instead.',
  defineExpose:
    'Unsupported `defineExpose()`. Communicate via props and `defineEmits()`, or use `useTemplateRef()` for DOM access.',
  defineModel:
    'Unsupported `defineModel()`. Use `defineProps` together with `defineEmits` instead.',
}

export function validateScript(sfc: ParsedSfc): void {
  if (!sfc.scriptAst || sfc.scriptContent === null) {
    return
  }

  const file = sfc.filePath
  const source = sfc.scriptContent
  const offset = sfc.scriptLineOffset

  const raise = (code: string, message: string, node: Node): never => {
    const startOffset = 'start' in node && typeof node.start === 'number' ? node.start : 0
    const pos = offsetToLineCol(source, startOffset)
    throw new VueStaticCompileError({
      code,
      message,
      file,
      line: offset + pos.line,
      column: pos.column,
    })
  }

  for (const stmt of sfc.scriptAst.body) {
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length > 1) {
      for (const decl of stmt.declarations) {
        const init = unwrapTsExpr(decl.init)
        if (
          init?.type === 'CallExpression' &&
          init.callee.type === 'Identifier' &&
          SINGLE_DECLARATOR_MACROS.has(init.callee.name)
        ) {
          raise(
            'NO_MULTI_DECLARATOR_MACRO',
            `Cannot combine \`${init.callee.name}()\` with multiple declarators in a single \`${stmt.kind}\` statement. Split each declaration into its own statement (e.g. \`const a = ref(0); const b = ref(1);\`).`,
            decl,
          )
        }
      }
    }

    if (stmt.type === 'ExportDefaultDeclaration') {
      raise(
        'NO_OPTIONS_API',
        'Options API (`export default { ... }`) is not supported. Write top-level setup statements directly, e.g. `const { title } = defineProps<{ title: string }>()` and `const count = ref(0)`.',
        stmt,
      )
    }

    walkAst(stmt, (node) => {
      if (
        node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression'
      ) {
        return false
      }
      if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await)) {
        raise(
          'NO_TOP_LEVEL_AWAIT',
          'Top-level `await` in `<script setup lang="ts">` is not supported because SFC scripts do not execute asynchronously at build time. Move async loading (such as `fetch` or `shiki`) into a `.ts` static data module or `[param].paths.ts` and pass the result via props.',
          node,
        )
      }
      return undefined
    })

    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const sourcePkg = stmt.source.value
      if (sourcePkg === 'vue') {
        const hasRuntimeSpecifier =
          stmt.specifiers.length === 0 ||
          stmt.specifiers.some(
            (spec) => spec.type !== 'ImportSpecifier' || spec.importKind !== 'type',
          )
        if (hasRuntimeSpecifier) {
          raise(
            'UNSUPPORTED_VUE_IMPORT',
            "Importing runtime APIs from `'vue'` is not supported. Import reactive primitives and macros from `'vite-plugin-vue-static'`, `'@vue-static-template/node'`, or `'@vue-static-template/core'` instead.",
            stmt,
          )
        }
      } else if (FRAMEWORK_MACRO_SOURCES.has(sourcePkg)) {
        for (const spec of stmt.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
            const importedName = getImportedSpecifierName(spec.imported)
            if (
              ALLOWED_COMPILE_TIME_SYMBOLS.has(importedName) &&
              spec.local.name !== importedName
            ) {
              raise(
                'NO_ALIASED_MACRO_IMPORT',
                `Aliased compile-time import \`${importedName} as ${spec.local.name}\` is not supported. Import \`${importedName}\` directly without an alias.`,
                spec,
              )
            }
          }
        }
      }
    }
  }

  walkAst(sfc.scriptAst, (node) => {
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      raise('NO_JSX', 'JSX/TSX is not supported. Write markup inside `<template>`.', node)
    }

    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
      const name = node.callee.name

      if (name === 'withDefaults') {
        raise(
          'NO_WITH_DEFAULTS',
          "Unsupported `withDefaults()`. Use Vue 3.5 destructuring defaults instead: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
          node,
        )
      }

      if (name === 'defineProps') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_PROPS',
            "Runtime `defineProps([...])` / `defineProps({...})` is not supported. Use type-based destructuring: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
            node,
          )
        }
      }

      if (name === 'defineEmits') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_EMITS',
            'Runtime `defineEmits([...])` / `defineEmits({...})` is not supported. Use type-based syntax: `const emit = defineEmits<{ change: [value: number] }>()`',
            node,
          )
        }
      }

      if (name === 'definePageMeta') {
        validateDefinePageMetaCall(node, raise)
      }

      if (BANNED_LIFECYCLES.has(name)) {
        raise(
          'NO_LIFECYCLE_HOOK',
          `Lifecycle hook \`${name}()\` is not supported. Place browser initialization logic directly at the top level of \`<script setup lang="ts">\`.`,
          node,
        )
      }

      if (name in BANNED_REACTIVITY_APIS) {
        raise('BANNED_VUE_API', BANNED_REACTIVITY_APIS[name]!, node)
      }
    }
  })
}

const ALLOWED_PAGE_META_KEYS = new Set(['title', 'description', 'lang', 'meta'])

function validateDefinePageMetaCall(
  node: Node & { type: 'CallExpression' },
  raise: (code: string, message: string, n: Node) => never,
): void {
  if (node.arguments.length !== 1 || node.arguments[0]?.type !== 'ObjectExpression') {
    raise(
      'INVALID_PAGE_META',
      "`definePageMeta()` requires a static object literal, e.g. `definePageMeta({ title: 'Home', description: '...' })`.",
      node,
    )
  }

  const obj = node.arguments[0]!
  if (obj.type !== 'ObjectExpression') return

  for (const prop of obj.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init' || prop.method) {
      raise(
        'INVALID_PAGE_META',
        '`definePageMeta()` only accepts static key-value properties (spread, computed keys, methods, and accessors are not supported).',
        prop,
      )
      return
    }
    const key =
      prop.key.type === 'Identifier'
        ? prop.key.name
        : prop.key.type === 'Literal' && typeof prop.key.value === 'string'
          ? prop.key.value
          : null
    if (!key || !ALLOWED_PAGE_META_KEYS.has(key)) {
      raise(
        'INVALID_PAGE_META',
        `Unsupported field \`${key ?? ''}\` in \`definePageMeta()\`. Allowed fields: title, description, lang, meta.`,
        prop,
      )
      return
    }
    if (key === 'meta') {
      if (prop.value.type !== 'ObjectExpression') {
        raise(
          'INVALID_PAGE_META',
          '`definePageMeta({ meta })` expects `meta` to be a static object literal with statically evaluable string values.',
          prop.value,
        )
        return
      }
      for (const mProp of prop.value.properties) {
        const validMetaKey =
          mProp.type === 'Property' &&
          !mProp.computed &&
          mProp.kind === 'init' &&
          !mProp.method &&
          (mProp.key.type === 'Identifier' ||
            (mProp.key.type === 'Literal' && typeof mProp.key.value === 'string'))
        if (!validMetaKey) {
          raise(
            'INVALID_PAGE_META',
            'Every entry inside `definePageMeta({ meta })` must be a static string-keyed property.',
            mProp,
          )
        }
      }
    }
  }
}
