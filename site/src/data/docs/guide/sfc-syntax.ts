import type { DocEntry } from '../../doc-types'
import { reactivityDoc } from './reactivity.js'

export const sfcSyntaxDocs: DocEntry[] = [
  {
    slug: 'syntax',
    group: '开发指南',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    title: '模板、插槽和静态语法',
    summary:
      '对齐 Vue 3.5 SFC 语法，只保留一套清晰、无歧义的静态写法：类型化脚本块、原生 CSS、属性绑定、编译期分支与插槽剪枝，以及 useId。',
    sections: [
      {
        id: 'script-and-style-blocks',
        heading: '脚本块、样式块与类型化宏',
        paragraphs: [
          '组件统一使用 `<script setup lang="ts">` 与原生 CSS（纯展示组件可省略脚本块），直接复用 Volar、TypeScript、Oxlint 和 Oxfmt 工具链，不依赖也不劫持 `vue` 运行时包。',
          '`defineProps<T>()` 与 `defineEmits<T>()` 完整支持内联类型以及跨文件导入的 `interface`、`type`、`extends` 和交叉类型。',
        ],
        table: {
          headers: ['维度', '唯一规范写法', '会被拦截的写法'],
          rows: [
            [
              '脚本块',
              '`<script setup lang="ts">`（纯静态可省略）',
              '裸 `<script>`、缺 `lang="ts"`、顶层 `await`、Options API、JSX/TSX',
            ],
            [
              '样式块',
              '`<style>` 或 `<style scoped>` 搭配原生 CSS / UnoCSS',
              '`lang="scss"`、`lang="less"`、`<style module>`、CSS `v-bind()`',
            ],
            [
              '组件宏',
              '`defineProps<T>()` 解构默认值与 `defineEmits<T>()`',
              '`withDefaults()`、`defineProps([...])`、`defineProps({...})`',
            ],
          ],
        },
        code: {
          lang: 'vue',
          title: '标准 SFC 结构与解构默认值',
          content: `<script setup lang="ts">
import type { CardProps } from '@/types/card'

const { title, count = 0 } = defineProps<CardProps>()
</script>

<template>
  <section class="card">
    <h2>{{ title }}</h2>
    <p>初始计数：{{ count }}</p>
  </section>
</template>

<style scoped>
.card {
  border: 1px solid var(--rule);

  & h2 {
    font-weight: 700;
  }
}
</style>`,
        },
      },
      {
        id: 'interpolation-and-bind',
        heading: '文本插值和属性绑定',
        paragraphs: [
          '文本输出统一使用 `{{ expr }}`，静态数据在构建期直接展开并自动转义。插入构建期生成的可信 HTML（如 Shiki 高亮或 Markdown 输出）时使用 `v-html`。',
          '属性绑定统一使用 `:attr="expr"`、同名简写 `:href` 和对象展开 `v-bind="obj"`，`:class` 与 `:style` 的对象及数组语法同样支持。',
        ],
        code: {
          lang: 'vue',
          title: '插值、同名简写和 v-bind',
          content: `<script setup lang="ts">
const href = 'https://vuejs.org'
const isActive = true
const linkAttrs = { target: '_blank', rel: 'noopener' }
</script>

<template>
  <a :href :class="{ 'is-active': isActive }" v-bind="linkAttrs">
    访问 Vue 3 官网
  </a>
</template>`,
        },
        table: {
          headers: ['模板能力', '规范写法', '不支持的写法'],
          rows: [
            ['文本插值', '`{{ expr }}`', '`v-text`'],
            [
              '属性绑定',
              '`:href="url"`、同名 `:href`、`v-bind="obj"`',
              '`v-bind:href`、动态 `:[attr]`',
            ],
            ['HTML 注入', '`v-html="compiledHtml"`', '直接拼接不可信用户输入'],
          ],
        },
      },
      {
        id: 'static-branching-and-lists',
        heading: '静态条件渲染和列表展开',
        paragraphs: [
          '当 `v-if`、`v-else-if`、`v-else` 或 `v-for` 仅依赖 `defineProps`、顶层常量或静态导入数据时，编译器会在构建期直接展开为纯 HTML，产出 **0 B JS**。',
          '静态 `v-if` 为假时，分支内引用的子组件连同其 CSS 与 JS 会被一并剪枝。',
        ],
        code: {
          lang: 'vue',
          title: '静态展开与假分支剪枝',
          content: `<script setup lang="ts">
const { showBanner = false } = defineProps<{ showBanner?: boolean }>()
const tags = ['SSG', 'Zero VDOM', 'Readable Output']
</script>

<template>
  <p v-if="showBanner">限时活动进行中</p>
  <ul class="tags">
    <li v-for="tag in tags">{{ tag }}</li>
  </ul>
</template>`,
        },
      },
      {
        id: 'slots-fallthrough-and-useid',
        heading: '插槽、$slots 剪枝、单根透传和 useId',
        paragraphs: [
          '插槽统一使用 `#header` 和 `#default="{ item }"` 简写，不支持 `v-slot:` 与 `slot="..."`。除具名插槽外，也支持静态表达式动态槽位名 `<slot :name="tab.id" />`。',
          '模板支持编译期 [$slots](../api/sfc-macros.html#slots) 存在性剪枝（如 `v-if="$slots.cover"`、`v-if="title || $slots.header"`、混合响应式 `v-if="open && $slots.footer"`）：未传内容的分支连同空壳节点在编译期直接移除并保持 0 B JS。禁止调用 `$slots.foo()` 或 `useSlots()`。',
          '纯静态单根子组件（含静态 `v-if`/`v-else` 各自单根）会自动透传 `class`、`:disabled` 与 `@click`；需要生成唯一 `id` 时使用编译期 [useId()](../api/dom-and-async.html#use-id)。',
        ],
        code: {
          lang: 'vue',
          title: '$slots 存在性剪枝、动态槽位名与 useId',
          content: `<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

const { title = '', tabs } = defineProps<{
  title?: string
  tabs: Array<{ id: string; label: string }>
}>()
defineSlots<{
  cover?: () => unknown
  header?: () => unknown
  footer?: () => unknown
}>()
const inputId = useId()
</script>

<template>
  <div v-if="$slots.cover" class="card-cover"><slot name="cover" /></div>
  <header v-if="title || $slots.header">
    <slot name="header"><h2>{{ title }}</h2></slot>
  </header>

  <label :for="inputId">订阅邮箱</label>
  <input :id="inputId" type="email" placeholder="you@example.com" />

  <section v-for="tab in tabs">
    <h3>{{ tab.label }}</h3>
    <slot :name="tab.id" />
  </section>
  <footer v-if="$slots.footer"><slot name="footer" /></footer>
</template>`,
        },
      },
    ],
  },
  reactivityDoc,
]
