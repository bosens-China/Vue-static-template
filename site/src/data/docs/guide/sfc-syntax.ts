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
      '只保留 Vue 3.5 最清晰的一套静态写法：脚本块、外部类型宏、原生 CSS、属性绑定、静态条件循环、编译期 $slots 存在性剪枝，以及静态动态插槽名和编译期唯一 ID。',
    sections: [
      {
        id: 'script-and-style-blocks',
        heading: '脚本块、样式块与类型化宏的唯一写法',
        paragraphs: [
          '组件统一使用 `<script setup lang="ts">` 与现代原生 CSS（纯展示组件可省略脚本块），对齐 Vue 3 SFC 语法与 Volar、TypeScript、Oxlint 和 Oxfmt 工具链（不依赖也不劫持 `vue` 运行时包）。',
          '`defineProps<...>()` 与 `defineEmits<...>()` 完整支持内联类型以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型。',
        ],
        compare: {
          left: {
            title: '唯一允许的规范写法',
            badge: '推荐',
            tone: 'positive',
            items: [
              '脚本块：`<script setup lang="ts">`（纯静态组件可省略）。',
              '样式块：`<style>` 或 `<style scoped>` 搭配原生 CSS 与 UnoCSS。',
              'Props / Emits：`defineProps<T>()` 解构默认值与 `defineEmits<T>()`。',
            ],
          },
          right: {
            title: '会被编译器拦截的写法',
            badge: '禁止',
            tone: 'negative',
            items: [
              '裸 `<script>`、`<script setup>`（缺 `lang="ts"`）、顶层 `await`、Options API 与 JSX/TSX。',
              '`<style lang="scss">`、`<style lang="less">` 和 `<style module>`。',
              '`withDefaults()`、`defineProps([...])` 和 `defineProps({...})`。',
            ],
          },
        },
        code: {
          lang: 'vue',
          title: '标准 SFC 结构、跨文件导入类型与 Vue 3.5 解构默认值',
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
  border: 1px solid hsl(var(--border));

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
          '文本输出统一使用双花括号 `{{ expr }}`。静态数据在编译期直接展开并自动转义，避免意外的 HTML 注入。',
          '需要插入构建期生成的可信 HTML（如 Shiki 代码高亮或 Markdown 解析结果）时，直接使用 `v-html`。',
          '属性绑定统一使用冒号简写 `:attr="expr"`、Vue 3.4 同名简写 `:href` 和对象展开 `v-bind="obj"`。`:class` 和 `:style` 的对象与数组写法同样完整支持。',
        ],
        code: {
          lang: 'vue',
          title: '插值、同名简写和 v-bind 批量展开',
          content: `<script setup lang="ts">
const href = 'https://vuejs.org'
const isActive = true
const linkAttrs = { target: '_blank', rel: 'noopener' }
</script>

<template>
  <a :href :class="{ 'text-primary': isActive }" v-bind="linkAttrs">
    访问 Vue 3 官网
  </a>
</template>`,
        },
        table: {
          headers: ['模板能力', '唯一写法', '不支持的旧写法'],
          rows: [
            ['文本插值', '`{{ expr }}`', '`v-text`'],
            [
              '属性绑定',
              '`:href="url"`、同名简写 `:href`、`v-bind="obj"`',
              '`v-bind:href="url"` 和动态参数 `:[attr]`',
            ],
            ['HTML 注入', '`v-html="compiledHtml"`', '把不可信的用户输入直接拼进 HTML'],
          ],
        },
      },
      {
        id: 'static-branching-and-lists',
        heading: '静态条件渲染和列表展开',
        paragraphs: [
          '当 `v-if`、`v-else-if`、`v-else` 或 `v-for` 只依赖 `defineProps`、顶层常量或静态导入的 `.json` 和 `.ts` 数据时，编译器会在构建期直接展开成最终 HTML。',
          '这一步产出 **0 B JS**。当静态 `v-if` 分支条件为假时，分支内引用的子组件连同它的 CSS 和 JS 也会被一并剪枝，不会输出多余文件。',
        ],
        code: {
          lang: 'vue',
          title: '编译期直接展开，假分支子组件自动剪枝',
          content: `<script setup lang="ts">
const { showBanner = false } = defineProps<{ showBanner?: boolean }>()
const tags = ['SSG', 'Zero VDOM', 'Readable Output']
</script>

<template>
  <p v-if="showBanner">限时活动进行中</p>
  <ul class="flex gap-2">
    <li v-for="tag in tags">{{ tag }}</li>
  </ul>
</template>`,
        },
      },
      {
        id: 'slots-fallthrough-and-useid',
        heading: '插槽、编译期 $slots 剪枝、单根透传和 useId',
        paragraphs: [
          '组件插槽统一使用 `#header` 和 `#default="{ item }"` 简写，不再支持旧版 `v-slot:` 或 `slot="..."`。在组件内部，除了 `<slot name="header">`，还支持静态表达式动态槽位名 `<slot :name="tab.id" />`（常用于选项卡和表格列分发；依赖响应式 `ref` 的运行时动态槽位名仍会在编译期报错）。',
          '模板内原生支持编译期 `$slots.<name>` 存在性检查与死分支剪枝（如 `v-if="$slots.cover"`、`v-if="title || $slots.header"`、混合响应式 `v-if="open && $slots.footer"`，以及静态转发 `<template v-if="$slots.x" #header><slot name="x" /></template>`）。编译器在每个调用点静态计算插槽是否包含有意义节点（自动忽略纯空白文本和注释），未传入的分支连同外层空壳 DOM 一起剪除并保持 **0 B JS**。注意 `$slots` 仅作为编译期存在性映射使用，禁止直接调用 `$slots.foo()`，`<script setup>` 中的 `useSlots()` 仍不受支持，`<template #foo>` 上亦不支持响应式 `v-if`。',
          '纯静态子组件只有一个根元素时，调用方传入的 `class`、`:disabled` 或 `@click` 会自动透传到根元素上。包括静态 `v-if` 和 `v-else` 各自单根（如在 `<a>` 和 `<button>` 之间二选一）的场景，子组件自身依然保持 **0 B JS**。',
          '需要为 `<label for>`、ARIA 属性或 HTML5 `popovertarget` 生成唯一 ID 时，直接调用 `useId()`。它在编译期替换为稳定的短字符串，不需要浏览器运行时。',
        ],
        code: {
          lang: 'vue',
          title: '编译期 $slots 存在性剪枝、静态动态槽位名与 useId',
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
  <!-- 调用方未传 #cover 时，整个 .card-cover 节点在编译期直接剪除（0 B JS） -->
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
