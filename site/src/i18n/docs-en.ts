import { buildNavGroups, type DocEntry } from '../data/doc-types.js'

export const enDocArticles: DocEntry[] = [
  {
    slug: 'introduction',
    group: 'Getting Started',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: 'Design Philosophy & Package Guide',
    summary:
      'Author static websites with Vue 3 SFCs and compile directly into native HTML, CSS, and on-demand JS. Start with the mental model and pick the right package.',
    sections: [
      {
        id: 'why-static-compiler',
        heading: 'What is Vue Static Template',
        paragraphs: [
          'Vue Static Template is a compile-time Vue 3 static site (SSG) compiler. You author pages with familiar `<script setup lang="ts">`, `<template>`, and `<style scoped>`, while the build emits clean semantic HTML with zero hydration markers (`<!--[-->`).',
          'Pure static pages ship **0 B JavaScript**. Local scalar reactivity compiles with 0 B shared runtime erasure, and deeper state or composables opt into a ~3.7 KB gzip lazy Proxy kernel only where needed. Every site build follows Layout A:',
        ],
        codes: [
          {
            lang: 'vue',
            title: 'src/pages/index.vue',
            content: `<script setup lang="ts">
const features = ['0 B JS static pages', 'Readable HTML output', 'On-demand islands']
</script>

<template>
  <main>
    <h1>Hello Static Vue</h1>
    <ul>
      <li v-for="item in features">{{ item }}</li>
    </ul>
  </main>
</template>`,
          },
          {
            lang: 'tree',
            title: 'dist/',
            content: `dist/
├── index.html                    # Semantic HTML, 0 B JS on static pages
└── assets/
    ├── css/
    │   ├── common-[hash].css     # Shared layout prefix (Lightning CSS minified)
    │   └── pages/index.css       # Page stylesheet (at most 1-2 links per page)
    └── js/                       # Emitted only for interactive pages and islands`,
          },
        ],
        tip: {
          variant: 'default',
          title: 'Safe Build Boundary',
          body: 'The compiler uses `@vue/compiler-sfc`, `oxc-parser`, `oxc-transform`, and `magic-string` purely for static analysis and code generation. Browser scripts are never executed in Node.js during builds.',
        },
      },
      {
        id: 'vue3-mental-model',
        heading: 'Key Differences from Standard Vue 3',
        paragraphs: [
          'If you already write Vue 3 Composition API, most authoring habits transfer directly. A few runtime-only features are intentionally omitted to keep static analysis deterministic:',
        ],
        table: {
          headers: ['Carried Over Directly', 'Intentionally Omitted & Alternative'],
          rows: [
            [
              '`<script setup lang="ts">`, `<template>`, `<style scoped>`',
              'Virtual DOM and client hydration (templates expand directly into real HTML)',
            ],
            [
              '`defineProps`, `defineEmits`, `defineSlots`, `defineModel`, `useTemplateRef`, `useId`',
              '`reactive`, `provide`, `inject` (use `ref()`, explicit props, and composables)',
            ],
            [
              '`{{ expr }}`, `:attr`, `v-bind="obj"`, `v-if`, `v-for`, `v-show`, `v-model`, `@event`, `#slot`',
              '`onMounted` and lifecycle hooks (place setup code directly at top level of `<script setup>`)',
            ],
            [
              '`ref()`, `computed()`, `watch()`, `watchEffect()`, and `use*` composables',
              'Vue Router, `KeepAlive`, `Teleport`, Options API, JSX, and SCSS/Less',
            ],
          ],
        },
      },
      {
        id: 'choose-package',
        heading: 'Package Overview',
        paragraphs: [
          'Install `vite-plugin-vue-static` directly for static websites. Adopt the lower-level compiler or optional ecosystem packages only when your workflow calls for them.',
        ],
        table: {
          headers: ['Package', 'Use Case', 'Documentation'],
          rows: [
            [
              '`vite-plugin-vue-static`',
              'Vite 8 static site plugin (file routing, layouts, i18n, and code splitting)',
              '[Plugin API](../api/vite-plugin.html)',
            ],
            [
              '`@vue-static-template/node`',
              'Vite-free Node.js programmatic compiler for email templates and reports',
              '[Node API](../api/node.html)',
            ],
            [
              '`@vue-static-template/core`',
              'Pure compiler kernel and browser entry (`./browser`) for playgrounds and custom tooling',
              '[Core API](../api/core.html)',
            ],
            [
              '`@vue-static-template/markdown`',
              'Optional Frontmatter Markdown extension and `getPages()` collection queries',
              '[Markdown API](../api/markdown.html)',
            ],
            [
              '`@vue-static-template/use`',
              'On-demand composables (`defineStore`, debounce/throttle, DOM observers)',
              '[Hooks Docs](../hooks/overview.html)',
            ],
            [
              '`@vue-static-template/lulu`',
              'Official zero-VDOM Vue SFC component library (0 B JS primitives, Top Layer overlays)',
              '[LuLu UI](../lulu/index.html)',
            ],
          ],
        },
      },
    ],
  },
  {
    slug: 'quick-start',
    group: 'Getting Started',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    title: 'Quick Start',
    summary:
      'Spin up your first static Vue 3 site on Vite 8: scaffold a true 0 B JS starter, write a static page, and inspect a live interactive island.',
    sections: [
      {
        id: 'install-and-config',
        heading: '1. Create or Wire Up a Project',
        paragraphs: [
          'Start fresh with `pnpm create vue-static` for a ready-to-run `minimal` (0 B JS) or `blog` (Markdown + batch routes) starter with `tsconfig.json`, Oxlint, and `verify` scripts preconfigured, or add the plugin to an existing Vite 8 project.',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'scaffold',
            content: `# Pure static 0 B JS minimal starter
pnpm create vue-static my-site --template minimal

# Or add to an existing Vite 8 project
pnpm add -D vite vite-plugin-vue-static`,
          },
          {
            lang: 'ts',
            title: 'vite.config.ts',
            content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [vueStatic()],
})`,
          },
        ],
        tip: {
          variant: 'default',
          title: 'Typechecking Without Installing Vue',
          body: 'Add `/// <reference types="vite-plugin-vue-static/client" />` in `src/env.d.ts` and configure `contentMappers` plus `.vue-static/**/*.d.ts` in `tsconfig.json` to typecheck `.vue` templates and `href()` routes with TypeScript 7.1.',
        },
      },
      {
        id: 'first-page',
        heading: '2. Write Your First 0 B JS Static Page',
        paragraphs: [
          'Pages live under `src/pages/` with no `src/App.vue` needed. Because the page below only renders static data without `ref()` or event handlers, `vite build` emits zero JavaScript files.',
        ],
        code: {
          lang: 'vue',
          title: 'src/pages/index.vue',
          content: `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'

definePageMeta({
  title: 'Hello Static Vue',
  description: 'Zero-runtime static page example',
})

const highlights = ['Zero hydration markers', 'Modern CSS', 'Readable output']
</script>

<template>
  <main>
    <h1>Hello, Vue Static Template</h1>
    <ul>
      <li v-for="item in highlights">{{ item }}</li>
    </ul>
  </main>
</template>`,
        },
        tip: {
          title: '0 B JS Guarantee',
          body: 'Enable `strictStatic: true` (or a route allowlist) in `vueStatic()` to fail builds immediately if a pure static page accidentally emits client scripts.',
        },
      },
      {
        id: 'interactive-starter',
        heading: '3. Add a Scoped Interactive Island',
        paragraphs: [
          'When a section needs interactivity, import `ref` and `computed` from `vite-plugin-vue-static` and wire named handlers. Try the live counter below and inspect the compiled HTML, CSS, and JS.',
        ],
        demo: {
          id: 'quick-start-counter',
          title: 'Interactive Island: Fine-Grained Counter',
          description:
            'Built with defineProps, ref, computed, :disabled, and <style scoped>. Scalar state compiles with 0 B shared runtime erasure.',
          badge: 'Live Demo',
          sourcePath: 'components/demos/QuickStartCounterDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'daily-workflow',
        heading: '4. Daily Commands & Core APIs',
        paragraphs: [
          'Daily work revolves around three commands: `pnpm dev` for live editing with in-place CSS HMR, `pnpm verify` (`check`, `typecheck`, `lint`, and `build`) before committing, and `pnpm build` for production output.',
        ],
        code: {
          lang: 'bash',
          title: 'workflow',
          content: `pnpm dev      # Start dev server (with /__vue-static/ inspector)
pnpm verify   # Run check + typecheck + lint + build together
pnpm build    # Emit production Layout A static assets`,
        },
        table: {
          headers: ['Core API', 'Purpose', 'API Reference'],
          rows: [
            [
              '`ref()`, `computed()`, `watch()`',
              'Local reactive state, derived values, and effects',
              '[Reactivity Core](../api/reactivity-core.html)',
            ],
            [
              '`defineProps()`, `defineEmits()`',
              'Component inputs, custom events, and `defineModel()`',
              '[SFC Macros](../api/sfc-macros.html)',
            ],
            [
              '`useTemplateRef()`, `useId()`',
              'DOM element refs and accessible unique IDs',
              '[DOM & Async](../api/dom-and-async.html)',
            ],
            [
              '`usePage()`, `href()`, `definePageMeta()`',
              'Page context, type-safe links, and SEO metadata',
              '[Page Macros](../api/page-macros.html)',
            ],
            [
              '`definePaths()`, `getPages()`',
              'Batch route generation and Markdown queries',
              '[Routing & Endpoints](../api/routing-and-endpoints.html)',
            ],
            [
              '`vueStatic()`, `markdown()`',
              'Vite 8 plugin and official Markdown extension',
              '[Vite Plugin](../api/vite-plugin.html)',
            ],
          ],
        },
      },
    ],
  },
]

export const enDocsNavGroups = buildNavGroups(enDocArticles)
