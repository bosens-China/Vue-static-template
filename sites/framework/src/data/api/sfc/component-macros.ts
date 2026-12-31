import type { ApiPageDoc } from '../types.js'

export const sfcMacrosApiPage: ApiPageDoc = {
  slug: 'sfc-macros',
  group: '单文件组件（SFC）',
  title: '组件宏与插槽',
  summary:
    'Vue 3 原生全局编译宏，仅在 <script setup lang="ts"> 顶层使用，无需显式导入；配合模板内编译期 $slots 存在性检查完成零 VDOM 组件通信与插槽剪枝。',
  importHint: '全局免导入（<script setup lang="ts">）',
  items: [
    {
      id: 'define-props',
      name: 'defineProps<T>()',
      badge: 'Vue 全局宏',
      summary: '在 `<script setup lang="ts">` 中通过纯 TypeScript 泛型声明组件接收的 props。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function defineProps<T extends object>(): T`,
      },
      details: [
        '仅支持 Vue 3.5 及以上解构默认值写法（`const { label, count = 0 } = defineProps<...>()`）。',
        '支持内联类型以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型。',
        '静态传参在编译期直接求值（0 B JS）；交互组件自动透传至 `initXxx(root, props)`；父组件传入响应式 prop 时按需生成 `{ update }` 细粒度同步句柄。',
        '禁止 `withDefaults()` 以及运行时数组或对象声明（`defineProps([...])` / `defineProps({...})`），违反将触发 `NO_WITH_DEFAULTS` 或 `INVALID_DEFINE_PROPS`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '解构默认值与外部类型导入',
          content: `<script setup lang="ts">
import type { BadgeProps } from '@/types/badge'

const { label, size = 'md' } = defineProps<BadgeProps>()
</script>

<template>
  <span :data-size="size">{{ label }}</span>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 模板、插槽和静态语法',
          path: 'framework/docs/syntax.html#script-and-style-blocks',
        },
        {
          label: '指南 · 父到子响应式 Props 同步',
          path: 'framework/docs/reactivity.html#component-v-model-and-props-sync',
        },
      ],
    },
    {
      id: 'define-emits',
      name: 'defineEmits<T>()',
      badge: 'Vue 全局宏',
      summary: '以纯 TypeScript 泛型声明组件可触发的事件及参数类型，编译期转换为回调调用。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function defineEmits<T extends (...args: never[]) => void>(): T
function defineEmits<T extends { [K in keyof T]: readonly unknown[] }>(): <K extends keyof T>(
  event: K,
  ...args: T[K]
) => void`,
      },
      details: [
        '支持具名元组、调用签名及跨文件导入类型；编译为 `initXxx(root, { onEvent })` 回调参数。',
        "模板中的 `emit('x')` 与 `$emit('x')` 在 0 B 擦除档和信号档统一改写为回调调用。",
        '事件名须为字符串字面量，不能把 `emit` 当普通值传递，也不支持运行时数组或对象声明，否则触发 `INVALID_DEFINE_EMITS`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '类型化事件回调',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const emit = defineEmits<{
  change: [value: boolean]
}>()

const checked = ref(false)

function toggle() {
  checked.value = !checked.value
  emit('change', checked.value)
}
</script>

<template>
  <button type="button" role="switch" :aria-checked="checked" @click="toggle">
    切换状态
  </button>
</template>`,
        },
      ],
      seeAlso: [
        { label: '指南 · 事件处理和修饰符', path: 'framework/docs/reactivity.html#event-handling' },
        { label: 'defineModel()', path: 'framework/api/sfc-macros.html#define-model' },
      ],
    },
    {
      id: 'define-model',
      name: 'defineModel<T>(name?, options?)',
      badge: 'Vue 全局宏 · 信号内核',
      summary: '声明与父组件 `v-model` 同步的双向绑定状态，返回可读写的 `Ref`。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function defineModel<T>(options?: { required?: boolean; default?: T }): Ref<T>
function defineModel<T>(name: string, options?: { required?: boolean; default?: T }): Ref<T>
// 未传 required 且未传 default 时返回 Ref<T | undefined>`,
      },
      details: [
        "`defineModel()` 对应父组件的 `v-model`，`defineModel('open')` 对应 `v-model:open`。",
        '写入 `.value` 会同步通知父组件；父组件未绑定时，作为组件内部状态独立工作。',
        '使用 `defineModel()` 的组件会按需接入共享轻信号内核。',
        '名称须为静态字符串字面量且不可重复声明；数组解构 `[model, modifiers]` 以及 `get` / `set` 转换选项会触发 `INVALID_DEFINE_MODEL`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '具名双向绑定面板',
          content: `<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })

function toggle() {
  open.value = !open.value
}
</script>

<template>
  <button type="button" :aria-expanded="open" @click="toggle">展开详情</button>
  <div v-show="open"><slot /></div>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 自定义组件 v-model',
          path: 'framework/docs/reactivity.html#component-v-model-and-props-sync',
        },
      ],
    },
    {
      id: 'define-slots',
      name: 'defineSlots<T>()',
      badge: 'Vue 全局宏 · 0 B',
      summary: '声明组件的具名与作用域插槽类型，仅供类型检查与模板 `$slots` 推导，编译期完全擦除。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function defineSlots<T extends Record<string, (props: never) => unknown>>(): T`,
      },
      details: [
        '纯类型宏，在编译产物中占 0 B JS。',
        '调用方须使用 `#name` 简写传入插槽，不支持旧版 `v-slot:` 与 `slot="..."`。',
        '组件内部支持静态表达式动态槽位名 `<slot :name="tab.id" />`；依赖响应式状态的动态槽位名触发 `NO_DYNAMIC_SLOT_NAME`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '声明可选具名插槽类型',
          content: `<script setup lang="ts">
defineSlots<{
  header?: () => unknown
  default?: () => unknown
}>()
</script>

<template>
  <section>
    <header v-if="$slots.header"><slot name="header" /></header>
    <div><slot /></div>
  </section>
</template>`,
        },
      ],
      seeAlso: [
        { label: '$slots 编译期剪枝', path: 'framework/api/sfc-macros.html#slots' },
        {
          label: '指南 · 插槽与单根透传',
          path: 'framework/docs/syntax.html#slots-fallthrough-and-useid',
        },
      ],
    },
    {
      id: 'slots',
      name: '$slots',
      badge: '模板内置 · 0 B',
      summary: '模板内的编译期插槽存在性映射，用于按调用点静态裁剪未传入插槽的外层 DOM。',
      details: [
        '支持纯静态判断（`v-if="$slots.cover"`、`v-if="title || $slots.header"`）、混合响应式判断（`v-if="open && $slots.footer"`）以及静态插槽转发（`<template v-if="$slots.x" #header>`）。',
        '编译器在每个调用点检查插槽是否包含有意义节点（自动忽略纯空白和 HTML 注释），死分支连同空壳节点一起剪除并保持 0 B JS。',
        '禁止直接调用 `$slots.foo()`，`<script setup>` 中也不支持 `useSlots()`；`<template #foo>` 上不支持依赖响应式状态的 `v-if`。',
      ],
      examples: [
        {
          lang: 'vue',
          title: '按调用点剪除空卡片封面与页脚',
          content: `<template>
  <article class="card">
    <div v-if="$slots.cover" class="card-cover"><slot name="cover" /></div>
    <div class="card-body"><slot /></div>
    <footer v-if="$slots.footer" class="card-footer"><slot name="footer" /></footer>
  </article>
</template>`,
        },
      ],
      seeAlso: [
        {
          label: '指南 · 插槽、编译期 $slots 剪枝和单根透传',
          path: 'framework/docs/syntax.html#slots-fallthrough-and-useid',
        },
      ],
    },
  ],
}
