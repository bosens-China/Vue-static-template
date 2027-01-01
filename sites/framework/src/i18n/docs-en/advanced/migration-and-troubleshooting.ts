import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const componentLibraryDocs: DocEntry[] = [
  {
    slug: 'components',
    ...enDocMeta.components!,
    sections: [
      {
        id: 'official-lulu-library',
        heading: 'Using @vue-static-template/lulu',
        paragraphs: [
          'If you do not want to build UI primitives from scratch, install the official zero-VDOM component library `@vue-static-template/lulu` (no `vue` dependency needed). Pure display components emit 0 B JS, and interactive widgets compile to fine-grained native DOM bindings.',
          'Browse every exported component, category, and live interactive demo on the standalone [LuLu UI Docs](../../lulu/index.html) site.',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/index.vue',
          content: `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'

const quickStartHref = href('/docs/[slug]', { slug: 'quick-start' })
</script>

<template>
  <LuButton variant="primary" :href="quickStartHref">Get Started</LuButton>
</template>`,
        },
      },
      {
        id: 'ecosystem-boundaries',
        heading: 'Ecosystem Compatibility',
        paragraphs: [
          "The plugin does not alias `'vue'`, and the browser output ships no virtual DOM. Check whether a dependency relies on the Vue runtime before installing:",
        ],
        table: {
          headers: ['Dependency Kind', 'Compatibility', 'Examples & Guidance'],
          rows: [
            [
              'Plain JS utilities & headless libs',
              'Install directly',
              '`@floating-ui/dom`, `dayjs`, `lodash-es` (split into `vendor/`)',
            ],
            ['Native Web Components', 'Install directly', 'Shoelace, Lit, custom elements'],
            [
              'Source-distributed `.vue` components',
              'Light adaptation',
              'shadcn-vue style source components with runtime deps removed',
            ],
            [
              'Pre-compiled VDOM UI libraries',
              'Incompatible',
              'Element Plus, Ant Design Vue, Naive UI (rely on `h()` and `Teleport`)',
            ],
          ],
        },
      },
      {
        id: 'authoring-zero-vdom-library',
        heading: 'Authoring Your Own Zero-VDOM Library',
        paragraphs: [
          'Follow these conventions when building an internal `.vue` component library so both `vite-plugin-vue-static` and `@vue-static-template/node` share a single reactivity kernel instance in dev and build:',
        ],
        bullets: [
          "**Reactivity imports**: Import `ref`, `computed`, `watch`, and `type TemplateRef` from `@vue-static-template/core/reactivity` (or your framework package)—never `from 'vue'`.",
          '**Component syntax**: Use Vue 3.5 destructured prop defaults (instead of `withDefaults`), static class maps (instead of `cva`), and a single root element for automatic attribute/event fallthrough.',
          '**Overlays & tokens**: Prefer HTML5 `popover="auto"`, `details[name]`, and `useId()` (0 B JS) for popovers/accordions, native `<dialog>` + `showModal()` for modals, and CSS custom property tokens for theming.',
          '**Package exports**: Expose raw `.vue` source files and `./tokens.css` in `package.json` `exports`; UnoCSS scans referenced `node_modules` `.vue` sources automatically.',
        ],
        code: {
          lang: 'vue',
          title: 'packages/ui/src/AcmeButton.vue (0 B JS)',
          content: `<script setup lang="ts">
const { variant = 'primary', href = '' } = defineProps<{
  variant?: 'primary' | 'outline'
  href?: string
}>()

const classMap = {
  primary: 'acme-btn acme-btn--primary',
  outline: 'acme-btn acme-btn--outline',
}
</script>

<template>
  <a v-if="href" :href="href" :class="classMap[variant]"><slot /></a>
  <button v-else type="button" :class="classMap[variant]"><slot /></button>
</template>`,
        },
      },
      {
        id: 'storybook-alias',
        heading: 'Previewing in Storybook (Optional)',
        paragraphs: [
          'If your team also runs Storybook with a real Vue 3 renderer, map the core package and its `./reactivity` subpath back to `vue` using a regex alias in `.storybook/main.ts` (avoid prefix object keys, which would rewrite to a nonexistent `vue/reactivity`).',
        ],
        code: {
          lang: 'ts',
          title: '.storybook/main.ts',
          content: `export default {
  async viteFinal(config) {
    config.resolve ??= {}
    const existing = Array.isArray(config.resolve.alias)
      ? config.resolve.alias
      : Object.entries(config.resolve.alias ?? {}).map(([find, replacement]) => ({
          find,
          replacement,
        }))
    config.resolve.alias = [
      { find: /^@vue-static-template\\/core(?:\\/reactivity)?$/, replacement: 'vue' },
      ...existing,
    ]
    return config
  },
}`,
        },
      },
    ],
  },
]
