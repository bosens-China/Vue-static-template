import type { Node } from 'oxc-parser'
import { VueStaticCompileError } from '../types.js'
import { offsetToLineCol, walkAst } from '../utils/ast.js'
import type { ParsedSfc } from './parse.js'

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
  reactive: '不支持 `reactive()`，请改用显式的 `ref()` 声明轻量响应式状态。',
  shallowRef: '不支持 `shallowRef()`，请统一使用 `ref()`。',
  shallowReactive: '不支持 `shallowReactive()`，请统一使用 `ref()`。',
  readonly: '不支持 `readonly()`，静态数据请直接用 `const` 声明。',
  shallowReadonly: '不支持 `shallowReadonly()`，请直接用 `const` 声明。',
  toRefs: '不支持 `toRefs()`，请直接使用 `ref()` 或 Vue 3.5 的 `defineProps` 解构。',
  toRef: '不支持 `toRef()`，请直接使用 `ref()` 或 Vue 3.5 的 `defineProps` 解构。',
  watch: '不支持 `watch()`，请在事件处理函数中直接执行更新逻辑，或使用 `computed()`。',
  watchEffect: '不支持 `watchEffect()`，请在事件处理函数中直接执行更新逻辑，或使用 `computed()`。',
  watchPostEffect: '不支持 `watchPostEffect()`，请改用显式事件处理函数。',
  watchSyncEffect: '不支持 `watchSyncEffect()`，请改用显式事件处理函数。',
  provide: '不支持 `provide()`，请通过组件 props 显式传递数据。',
  inject: '不支持 `inject()`，请通过组件 props 显式接收数据。',
  defineComponent: '不支持 `defineComponent()`，请直接使用 `<script setup lang="ts">` 写法。',
  defineAsyncComponent: '不支持 `defineAsyncComponent()`，静态编译需要显式 `import` 子组件。',
  defineOptions: '不支持 `defineOptions()`。',
  defineExpose: '不支持 `defineExpose()`。',
  defineModel: '不支持 `defineModel()`，请使用 `defineProps` + `defineEmits` 组合。',
}

const ALLOWED_VUE_IMPORTS = new Set([
  'ref',
  'computed',
  'useTemplateRef',
  'useId',
  'defineProps',
  'defineEmits',
  'defineSlots',
  'definePageMeta',
])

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
    if (stmt.type === 'ExportDefaultDeclaration') {
      raise(
        'NO_OPTIONS_API',
        '不支持 Vue 2 / Options API（`export default { ... }`）。请直接编写顶层 setup 语句，例如 `const { title } = defineProps<{ title: string }>()` 与 `const count = ref(0)`。',
        stmt,
      )
    }

    if (
      stmt.type === 'ImportDeclaration' &&
      stmt.importKind !== 'type' &&
      stmt.source.value === 'vue'
    ) {
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' && spec.importKind !== 'type') {
          const importedName =
            spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value
          if (BANNED_LIFECYCLES.has(importedName)) {
            raise(
              'NO_LIFECYCLE_HOOK',
              `不支持生命周期钩子 \`${importedName}\`。本编译器采用零生命周期模型，请将浏览器初始化逻辑直接写在 \`<script setup lang="ts">\` 顶层。`,
              spec,
            )
          }
          if (importedName in BANNED_REACTIVITY_APIS) {
            raise('BANNED_VUE_API', BANNED_REACTIVITY_APIS[importedName]!, spec)
          }
          if (!ALLOWED_VUE_IMPORTS.has(importedName)) {
            raise(
              'UNSUPPORTED_VUE_API',
              `不支持从 'vue' 导入 \`${importedName}\`。仅支持：ref、computed、useTemplateRef、useId、defineProps、defineEmits、defineSlots、definePageMeta。`,
              spec,
            )
          }
        }
      }
    }
  }

  walkAst(sfc.scriptAst, (node) => {
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      raise('NO_JSX', '不支持 JSX/TSX 语法。请将视图结构写在 `<template>` 块中。', node)
    }

    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
      const name = node.callee.name

      if (name === 'withDefaults') {
        raise(
          'NO_WITH_DEFAULTS',
          "不支持 `withDefaults()`。请改用 Vue 3.5 原生解构默认值写法：`const { title = '默认' } = defineProps<{ title?: string }>()`。",
          node,
        )
      }

      if (name === 'defineProps') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_PROPS',
            "禁止运行时写法 `defineProps([...])` / `defineProps({...})`。唯一规范写法为类型声明加解构：`const { title = '默认' } = defineProps<{ title?: string }>()`。",
            node,
          )
        }
      }

      if (name === 'defineEmits') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_EMITS',
            '禁止运行时写法 `defineEmits([...])` / `defineEmits({...})`。唯一规范写法为类型声明：`const emit = defineEmits<{ change: [value: number] }>()`。',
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
          `不支持生命周期钩子 \`${name}()\`。本编译器采用零生命周期模型，请将浏览器逻辑直接写在 \`<script setup lang="ts">\` 顶层。`,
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
      "`definePageMeta()` 必须传入静态对象字面量，例如 `definePageMeta({ title: '首页', description: '...' })`。",
      node,
    )
  }

  const obj = node.arguments[0]!
  if (obj.type !== 'ObjectExpression') return

  for (const prop of obj.properties) {
    if (prop.type !== 'Property' || prop.computed) {
      raise(
        'INVALID_PAGE_META',
        '`definePageMeta()` 仅支持静态键值对（不支持展开运算符或计算属性名）。',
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
        `\`definePageMeta()\` 不支持字段 \`${key ?? ''}\`，仅支持：title、description、lang、meta。`,
        prop,
      )
      return
    }
    if (key === 'meta') {
      if (prop.value.type !== 'ObjectExpression') {
        raise(
          'INVALID_PAGE_META',
          '`definePageMeta({ meta })` 的 `meta` 字段必须是静态对象字面量（键值对均为字符串字面量）。',
          prop.value,
        )
        return
      }
      for (const mProp of prop.value.properties) {
        if (
          mProp.type !== 'Property' ||
          mProp.computed ||
          !(mProp.value.type === 'Literal' && typeof mProp.value.value === 'string')
        ) {
          raise(
            'INVALID_PAGE_META',
            '`definePageMeta({ meta })` 中的每个字段值必须是静态字符串字面量，不支持动态表达式。',
            mProp,
          )
        }
      }
    } else if (!(prop.value.type === 'Literal' && typeof prop.value.value === 'string')) {
      raise(
        'INVALID_PAGE_META',
        `\`definePageMeta({ ${key} })\` 的值必须是静态字符串字面量，不支持动态变量或表达式。`,
        prop.value,
      )
    }
  }
}
