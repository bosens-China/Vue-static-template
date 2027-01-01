import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const reactivityDocs: DocEntry[] = [
  {
    slug: 'reactivity',
    ...enDocMeta.reactivity!,
    sections: [
      {
        id: 'reactivity-fundamentals',
        heading: 'ref() & computed(): Dual-Tier Compilation',
        paragraphs: [
          'Reactivity primitives must be imported explicitly from your installed package (`vite-plugin-vue-static`, `@vue-static-template/node`, `@vue-static-template/core`, or `@vue-static-template/core/reactivity`).',
          'Importing runtime symbols from `vue` inside `.vue` files is rejected (`import type` is allowed), and each primitive or macro must be declared in its own single-variable statement.',
          'The compiler automatically chooses between two tiers per component with zero manual flags (see [Reactivity Core API](../api/reactivity-core.html)):',
        ],
        table: {
          headers: ['Tier', 'Trigger Condition', 'Runtime Cost'],
          rows: [
            [
              '0 B Compile-Time Erasure',
              'Non-escaping local primitive scalar `ref()` / `computed()`',
              '0 B runtime library; erased to plain `let` and targeted DOM updates',
            ],
            [
              'Lazy Deep Proxy Kernel',
              'Object / Array / Map / Set state, escaping refs, external `useXxx`, or `watch` / `watchEffect`',
              'One shared `reactivity-[hash].js` chunk across pages (~3.7 KB gzip)',
            ],
          ],
        },
        codes: [
          {
            lang: 'vue',
            title: 'Input SFC (scalar ref + computed)',
            content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)

function handleAdd() {
  count.value++
}
</script>

<template>
  <p>{{ count }} × 2 = {{ doubled }}</p>
  <button type="button" @click="handleAdd">Add 1</button>
</template>`,
          },
          {
            lang: 'js',
            title: 'Compiled output (0 B erased, no reactivity runtime)',
            content: `let count = 1
const doubled = () => count * 2
const p = document.querySelector('[data-ref="p-1"]')
const btn = document.querySelector('[data-ref="btn-1"]')

function update() {
  p.textContent = \`\${count} × 2 = \${doubled()}\`
}

btn.addEventListener('click', () => {
  count++
  update()
})`,
          },
        ],
      },
      {
        id: 'dynamic-conditionals-and-lists',
        heading: 'Dynamic v-if, v-for & v-show',
        paragraphs: [
          'When `v-if` or `v-for` depends on `ref()` or `computed()`, the compiler pre-renders initial HTML and adopts existing DOM nodes at runtime. Dynamic `v-if` separates branch switching from in-branch updates, and keyed dynamic `v-for` reuses real DOM row elements and preserves input focus.',
          'Dynamic blocks inline stateless child components automatically and mount single-root stateful child components with automatic cleanup on branch switch or row removal. `defineAsyncComponent`, multi-root stateful children, complex dynamic slots, and `useId()` inside dynamic blocks raise `NO_COMPONENT_IN_DYNAMIC_BLOCK`; `<component :is>` raises `NO_DYNAMIC_COMPONENT`.',
        ],
        table: {
          headers: ['Directive Case', 'Data Source', 'Compiled Behavior'],
          rows: [
            [
              'Static v-if & v-for',
              'props, constants, static `.json`/`.ts`',
              'Unrolled to plain HTML at build time (0 B JS); false branches pruned',
            ],
            [
              'Dynamic v-if & keyed v-for',
              '`ref()` or `computed()`',
              'Targeted branch updates and keyed DOM row reuse',
            ],
            [
              'v-show',
              '`ref()` or `computed()`',
              'Toggles `style.display`; keeps DOM state intact',
            ],
          ],
        },
        tip: {
          variant: 'warning',
          title: 'Editable Dynamic Lists Require a Stable :key',
          body: 'Dynamic `v-for` blocks containing form inputs without `:key` emit `[UNKEYED_EDITABLE_V_FOR]` and fall back to full block replacement. Stateful child lists that reorder or splice mid-list also need `:key`.',
        },
      },
      {
        id: 'event-handling',
        heading: 'Event Handling & Modifiers',
        paragraphs: [
          'Always bind events with `@event` shorthand pointing to a named function (`@click="handleClick"`) or named call (`@click="selectTab(\'css\')"` with optional `$event`, e.g. `@input="onInput($event)"`). Inline assignments (`NO_INLINE_EVENT_ASSIGNMENT`) and anonymous arrow functions (`NO_ANONYMOUS_EVENT_HANDLER`) are rejected so compiled handler names match your source.',
        ],
        table: {
          headers: ['Modifier', 'Effect', 'Typical Use'],
          rows: [
            ['`.prevent`', 'Calls `event.preventDefault()`', 'Form submission, intercepted links'],
            ['`.stop`', 'Calls `event.stopPropagation()`', 'Prevent clicks from bubbling out'],
            ['`.once`', 'Registers `{ once: true }`', 'One-shot tracking or onboarding'],
          ],
        },
        code: {
          lang: 'vue',
          title: 'Named event handlers and common modifiers',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const activeTab = ref('html')

function handleSubmit() {
  // Submit form
}

function selectTab(name: string) {
  activeTab.value = name
}

function trackFirstClick() {
  // Fires once only
}
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <button type="button" @click.stop="selectTab('css')">Switch to CSS</button>
    <button type="button" @click.once="trackFirstClick">Track once</button>
  </form>
</template>`,
        },
      },
      {
        id: 'forms-and-template-refs',
        heading: 'Form v-model & Template Refs',
        paragraphs: [
          'Inputs, textareas, checkboxes, and selects bind directly to `ref()` with `v-model` (`<input type="number">` coerces to numbers automatically). For direct DOM access, use `useTemplateRef<T>(\'name\')`, which compiles to `root.querySelector(\'[data-ref="name"]\')`.',
        ],
        demo: {
          id: 'syntax-directives',
          title: 'Interactive Demo: Forms, Template Refs & Dynamic Lists',
          description:
            'Add items, focus the input programmatically, or toggle panels, then inspect the compiled HTML, CSS, and JS.',
          badge: 'Directives Demo',
          sourcePath: 'components/demos/SyntaxDirectivesDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'component-v-model-and-props-sync',
        heading: 'Component v-model & Reactive Prop Sync',
        paragraphs: [
          'When passing a reactive `ref` or `computed` prop to a child component, the compiler emits an `{ update(nextProps) }` handle for fine-grained prop updates; static props remain 0 B.',
          'Custom components support Vue 3 `v-model="value"`, named `v-model:open="isOpen"`, and `.trim` / `.number` modifiers, desugared at compile time into props and `update:*` callbacks.',
        ],
        code: {
          lang: 'vue',
          title: 'Parent driving a child with v-model',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import EditDrawer from '@/components/EditDrawer.vue'

const drawerOpen = ref(false)
const keyword = ref('')

function openDrawer() {
  drawerOpen.value = true
}
</script>

<template>
  <button type="button" @click="openDrawer">Edit settings</button>
  <EditDrawer v-model:open="drawerOpen" v-model.trim="keyword" />
</template>`,
        },
      },
      {
        id: 'composables-and-watch',
        heading: 'Composables & watch / watchEffect',
        paragraphs: [
          'Extract reusable client logic into external `.ts` modules; functions returning `ref`/`computed` must follow the `useXxx` naming convention. Ready-made stores and DOM utilities live in `@vue-static-template/use` (see [Hooks Docs](../../hooks/overview.html)).',
          "External composables are deduplicated across pages and share the single lazy Proxy kernel: in default `compact` mode they bundle into `assets/js/chunks/` (hashed), while `build: { minify: false }` or `bundleStrategy: 'readable'` emits them to `assets/js/composables/<name>.js`.",
          'Always import primitives from `@vue-static-template/core/reactivity` (or your framework package) instead of `vue`. See [Compile Limits & Error Reference](./troubleshooting.html) if any pattern is rejected.',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/composables/useDark.ts',
            content: `import { ref, watch } from 'vite-plugin-vue-static'

export function useDark(storageKey = 'theme') {
  const isDark = ref(document.documentElement.classList.contains('dark'))

  watch(isDark, (dark) => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem(storageKey, dark ? 'dark' : 'light')
  })

  function toggle() {
    isDark.value = !isDark.value
  }

  return { isDark, toggle }
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/ThemeToggle.vue',
            content: `<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useDark } from '@/composables/useDark'

const { isDark, toggle } = useDark()
const label = computed(() => (isDark.value ? 'Switch to light mode' : 'Switch to dark mode'))
</script>

<template>
  <button type="button" :aria-label="label" @click="toggle">
    {{ isDark ? 'Light' : 'Dark' }}
  </button>
</template>`,
          },
        ],
      },
      {
        id: 'reactivity-decision',
        heading: 'Choosing the Right Primitive',
        paragraphs: ['Pick the minimal primitive for each task to keep client JS tiny:'],
        table: {
          headers: ['Scenario', 'Recommended Primitive', 'Output & Notes'],
          rows: [
            ['Pure static display & loops', 'Top-level constants / `.ts` data', '0 B client JS'],
            ['Derived values', '`computed()`', 'Local scalars keep 0 B erasure'],
            ['Direct DOM access', '`useTemplateRef()`', 'Built-in macro; keeps 0 B erasure'],
            [
              'React to state changes',
              '`watch()`',
              'Uses Proxy kernel; prefer event callbacks when simple',
            ],
            [
              'Multi-dependency side effects',
              '`watchEffect()`',
              'Clean up with `onCleanup` or `onWatcherCleanup`',
            ],
            ['3rd-party DOM mounting', '`useElementEffect`', 'From `@vue-static-template/use`'],
            [
              'Custom two-way binding',
              '`defineModel()`',
              'Uses Proxy kernel; pairs with parent `v-model`',
            ],
            [
              'Cross-component / cross-page state',
              '`defineStore()`',
              'From `@vue-static-template/use` with persistence',
            ],
            [
              'Heavy below-the-fold widgets',
              '`defineAsyncComponent()`',
              'Combine with `hydrateOnVisible` for lazy loading',
            ],
            [
              'App code',
              'Avoid `effect()`',
              'Synchronous without batching; reserved for compiler internals',
            ],
          ],
        },
      },
    ],
  },
]
