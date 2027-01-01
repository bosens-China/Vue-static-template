import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const sfcSyntaxDocs: DocEntry[] = [
  {
    slug: 'syntax',
    ...enDocMeta.syntax!,
    sections: [
      {
        id: 'script-and-style-blocks',
        heading: 'Script Blocks, Style Blocks & Typed Macros',
        paragraphs: [
          'Every component uses `<script setup lang="ts">` and native CSS (purely presentational components may omit `<script setup>`). This integrates directly with the TypeScript 7.1 Content Mapper, Oxlint, and Oxfmt without needing or hijacking the `vue` runtime package.',
          '`defineProps<T>()` and `defineEmits<T>()` fully support inline types as well as cross-file imported `interface`, `type`, `extends`, and intersection types.',
        ],
        table: {
          headers: ['Area', 'Canonical Syntax', 'Rejected Syntax'],
          rows: [
            [
              'Script block',
              '`<script setup lang="ts">` (omittable for pure static SFCs)',
              'Bare `<script>`, missing `lang="ts"`, top-level `await`, Options API, JSX/TSX',
            ],
            [
              'Style block',
              '`<style>` or `<style scoped>` with native CSS / UnoCSS',
              '`lang="scss"`, `lang="less"`, `<style module>`, CSS `v-bind()`',
            ],
            [
              'Component macros',
              '`defineProps<T>()` destructured defaults and `defineEmits<T>()`',
              '`withDefaults()`, `defineProps([...])`, `defineProps({...})`',
            ],
          ],
        },
        code: {
          lang: 'vue',
          title: 'Canonical SFC with destructured defaults',
          content: `<script setup lang="ts">
import type { CardProps } from '@/types/card'

const { title, count = 0 } = defineProps<CardProps>()
</script>

<template>
  <section class="card">
    <h2>{{ title }}</h2>
    <p>Initial count: {{ count }}</p>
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
        heading: 'Text Interpolation & Attribute Binding',
        paragraphs: [
          'Use `{{ expr }}` for text output; static values expand at build time and are escaped automatically. Use `v-html` for trusted build-time HTML such as Shiki-highlighted code or Markdown output.',
          'Bind attributes with `:attr="expr"`, same-name shorthand `:href`, and object spread `v-bind="obj"`. Both object and array forms of `:class` and `:style` are supported.',
        ],
        code: {
          lang: 'vue',
          title: 'Interpolation, same-name shorthand, and v-bind',
          content: `<script setup lang="ts">
const href = 'https://vuejs.org'
const isActive = true
const linkAttrs = { target: '_blank', rel: 'noopener' }
</script>

<template>
  <a :href :class="{ 'is-active': isActive }" v-bind="linkAttrs">
    Visit Vue 3 Docs
  </a>
</template>`,
        },
        table: {
          headers: ['Feature', 'Canonical Syntax', 'Unsupported'],
          rows: [
            ['Text interpolation', '`{{ expr }}`', '`v-text`'],
            [
              'Attribute binding',
              '`:href="url"`, shorthand `:href`, `v-bind="obj"`',
              '`v-bind:href`, dynamic `:[attr]`',
            ],
            ['HTML injection', '`v-html="compiledHtml"`', 'Raw untrusted user HTML'],
          ],
        },
      },
      {
        id: 'static-branching-and-lists',
        heading: 'Static Conditionals & List Expansion',
        paragraphs: [
          'When `v-if`, `v-else-if`, `v-else`, or `v-for` depends solely on `defineProps`, top-level constants, or statically imported data, the compiler unrolls everything into plain HTML at build time with **0 B JS**.',
          'When a static `v-if` evaluates to `false`, child components inside that branch—along with their CSS and JS—are pruned completely.',
        ],
        code: {
          lang: 'vue',
          title: 'Static expansion and dead-branch pruning',
          content: `<script setup lang="ts">
const { showBanner = false } = defineProps<{ showBanner?: boolean }>()
const tags = ['SSG', 'Zero VDOM', 'Readable Output']
</script>

<template>
  <p v-if="showBanner">Limited-time promotion</p>
  <ul class="tags">
    <li v-for="tag in tags">{{ tag }}</li>
  </ul>
</template>`,
        },
      },
      {
        id: 'slots-fallthrough-and-useid',
        heading: 'Slots, $slots Pruning, Fallthrough & useId',
        paragraphs: [
          'Use `#header` and `#default="{ item }"` shorthand for slots; `v-slot:` and `slot="..."` are disallowed. Named slots also support static dynamic slot names such as `<slot :name="tab.id" />`.',
          'Templates support compile-time [$slots](../api/sfc-macros.html#slots) presence pruning (e.g. `v-if="$slots.cover"`, `v-if="title || $slots.header"`, or mixed reactive `v-if="open && $slots.footer"`).',
          'Omitted slot branches and empty wrapper elements are stripped at compile time with 0 B JS; calling `$slots.foo()` or `useSlots()` is disallowed.',
          'Pure static single-root child components (including static `v-if`/`v-else` branches that each have a single root) automatically forward `class`, `:disabled`, and `@click`. Generate unique IDs with compile-time [useId()](../api/dom-and-async.html#use-id).',
        ],
        code: {
          lang: 'vue',
          title: '$slots presence pruning, dynamic slot names, and useId',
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

  <label :for="inputId">Newsletter email</label>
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
]
