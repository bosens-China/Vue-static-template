import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const troubleshootingDoc: DocEntry = {
  slug: 'troubleshooting',
  ...enDocMeta.troubleshooting!,
  sections: [
    {
      id: 'compile-error-format',
      heading: 'Diagnostic Format',
      paragraphs: [
        'Unsupported syntax or asset imports immediately throw `VueStaticCompileError` with an error `code`, file path, line/column location, code `frame`, and actionable `hint`.',
        'In dev, a structured error overlay renders the frame; in terminals and CI, run `vue-static check --watch` (or `--format json` for machine-readable output).',
      ],
    },
    {
      id: 'script-and-style-errors',
      heading: 'Script & Style Restrictions',
      paragraphs: [
        'Scripts must use `<script setup lang="ts">`, and styles must use modern native CSS:',
      ],
      table: {
        headers: ['Disallowed Syntax / API', 'Error Code', 'Canonical Alternative'],
        rows: [
          [
            '`<script>`, `<script setup>`, `<script lang="ts">`',
            '`REQUIRE_SCRIPT_SETUP_TS`',
            'Use `<script setup lang="ts">` (or omit script on pure static SFCs)',
          ],
          [
            '`export default { data(), methods }`',
            '`NO_OPTIONS_API`',
            'Write top-level bindings inside `<script setup lang="ts">`',
          ],
          [
            '`lang="jsx"`, `lang="tsx"`, JSX nodes',
            '`NO_JSX`',
            'Author markup inside `<template>`',
          ],
          [
            'Top-level `await` inside `<script setup>`',
            '`NO_TOP_LEVEL_AWAIT`',
            'Move async fetches into `.ts` data modules or `.paths.ts`',
          ],
          [
            '`<style lang="scss/less">` and `<style module>`',
            '`NO_STYLE_PREPROCESSOR` / `NO_STYLE_MODULE`',
            'Use modern native CSS and `<style scoped>`',
          ],
          [
            '`import styles from "./a.css"` or `*.module.css`',
            '`UNSUPPORTED_CSS_IMPORT`',
            'Use side-effect import `import "@/styles/a.css"`, or `?raw` for text',
          ],
        ],
      },
    },
    {
      id: 'template-and-component-errors',
      heading: 'Template & Component Restrictions',
      paragraphs: [
        'Templates enforce a single shorthand form and omit VDOM-coupled built-in components:',
      ],
      table: {
        headers: ['Disallowed Syntax / API', 'Error Code', 'Canonical Alternative'],
        rows: [
          [
            '`v-bind:`, `v-on:`, `v-slot:`, `v-text`, `v-once`, `v-memo`',
            '`NO_V_*` error codes',
            'Use `:attr`, `@event`, `#slot`, and `{{ expr }}` shorthands',
          ],
          [
            'Dynamic directive arguments `:[attr]`, `@[evt]`, `#[name]`',
            '`NO_DYNAMIC_DIRECTIVE_ARG`',
            'Use fixed directive names or `v-bind="obj"`',
          ],
          [
            'Reactive `<slot :name="refVar">`',
            '`NO_DYNAMIC_SLOT_NAME`',
            'Static expressions only; use `v-if` / `v-show` for runtime switching',
          ],
          [
            '`@click="count++"`, `@click="() => ..."`',
            '`NO_INLINE_EVENT_ASSIGNMENT` / `NO_ANONYMOUS_EVENT_HANDLER`',
            'Extract a named handler `@click="inc"` or `@click="select(id)"`',
          ],
          [
            '`defineAsyncComponent`, multi-root stateful children, complex dynamic slots, or `useId()` inside dynamic `v-if` / `v-for`',
            '`NO_COMPONENT_IN_DYNAMIC_BLOCK`',
            'Use a single root element, move async components outside dynamic blocks, and pass IDs via props',
          ],
          [
            '`<component :is>`',
            '`NO_DYNAMIC_COMPONENT`',
            'Use explicit `v-if` / `v-else-if` branches',
          ],
          [
            '`<Teleport>`, `<Transition>`, `<KeepAlive>`',
            '`NO_BUILTIN_COMPONENT`',
            'Use native `<dialog>`/`popover`, CSS transitions, and `v-show`',
          ],
        ],
      },
    },
    {
      id: 'reactivity-and-macro-errors',
      heading: 'Reactivity & Macro Restrictions',
      paragraphs: [
        'Import reactivity primitives from your framework package and declare typed macros:',
      ],
      table: {
        headers: ['Disallowed Syntax / API', 'Error Code', 'Canonical Alternative'],
        rows: [
          [
            '`withDefaults()` and runtime `defineProps([...])`',
            '`NO_WITH_DEFAULTS` / `INVALID_DEFINE_PROPS`',
            'Use Vue 3.5 typed `defineProps<T>()` with destructured defaults',
          ],
          [
            "Runtime imports from `'vue'` inside `.vue`",
            '`UNSUPPORTED_VUE_IMPORT`',
            'Import from your framework package or `@vue-static-template/core/reactivity` (`import type` is allowed)',
          ],
          [
            '`reactive`, `toRefs`, `provide`, `inject`',
            '`BANNED_VUE_API`',
            'Use `ref()`, `shallowRef()`, `computed()`, `watch()`, and explicit props',
          ],
          [
            '`onMounted`, `onUnmounted`, and lifecycle hooks',
            '`NO_LIFECYCLE_HOOK`',
            'Run initialization directly at top level of `<script setup lang="ts">`',
          ],
          [
            'Invalid `v-model` targets or modifiers',
            '`INVALID_V_MODEL` / `UNSUPPORTED_V_MODEL_MODIFIER` / `UNSUPPORTED_COMPONENT_V_MODEL`',
            'Bind writable `ref`s; native elements allow `.trim`/`.number`/`.lazy`, components allow `.trim`/`.number`',
          ],
          [
            '`flush: "pre"` in `watch` / `watchEffect`',
            '`UNSUPPORTED_WATCH_FLUSH`',
            "Use `flush: 'post'` (default) or `flush: 'sync'`",
          ],
        ],
      },
    },
    {
      id: 'asset-and-routing-errors',
      heading: 'Asset Imports & Routing Errors',
      paragraphs: ['Common rejections for asset imports, frontmatter parsing, and route setup:'],
      table: {
        headers: ['Disallowed Syntax / Condition', 'Error Code', 'Canonical Alternative'],
        rows: [
          [
            '`?worker`, `.wasm?init`, or `virtual:*` inside `.vue`',
            '`UNSUPPORTED_VITE_IMPORT`',
            'Move into a standalone `.ts` module handled by Vite 8',
          ],
          [
            'Named imports on assets or `?raw`/`?url`/`?inline`',
            '`UNSUPPORTED_ASSET_NAMED_IMPORT`',
            'Use default import, e.g. `import hero from "@/assets/hero.png"`',
          ],
          [
            'Invalid frontmatter YAML or non-object root',
            '`INVALID_FRONTMATTER`',
            'Fix YAML inside `---` and ensure the top-level value is an object',
          ],
          [
            '`.md` and `.vue` mapping to the same route',
            '`ROUTE_CONFLICT`',
            'Keep one source file or rename the route',
          ],
          [
            'Missing `vueStatic()` in `vite.config.*`',
            '`MISSING_VUE_STATIC_PLUGIN`',
            'Register `vueStatic()` in `plugins` and retry',
          ],
          [
            'Unknown code in `diagnostics.rules`',
            '`UNKNOWN_DIAGNOSTIC_RULE`',
            'Fix the typo or register custom codes in `ContentExtension.diagnosticCodes`',
          ],
        ],
      },
    },
    {
      id: 'build-warnings',
      heading: 'End-of-Build Warnings',
      paragraphs: [
        'Mixing build-time packages (`marked`, `shiki`) with browser helpers triggers `BARE_SIDE_EFFECT_VENDOR`; split them into separate `.ts` files.',
        'Inline payloads above 16 KB suggest moving data to static JSON fetched on demand; images above 500 KB trigger `LARGE_IMAGE_ASSET`.',
        'Page entries, local closures, or component scripts over 48 KB trigger `LARGE_PAGE_SCRIPT` (configurable via `largePageScriptThreshold`). Adjust severities in [diagnostics.rules](../api/diagnostics-and-cli.html#diagnostics-rules).',
      ],
    },
    {
      id: 'api-non-goals',
      heading: 'Intentional Non-Goals & Alternatives',
      paragraphs: [
        'The core framework intentionally omits these runtime APIs in favor of static alternatives:',
      ],
      table: {
        headers: ['Omitted API', 'Why It Is Omitted', 'Recommended Alternative'],
        rows: [
          [
            '`reactive` / `toRefs`',
            'Destructuring drops reactivity easily; `ref()` covers all cases',
            '`ref()` via `.value.xxx`',
          ],
          [
            'Built-in SPA state store',
            'MPA pages do not share client memory across navigations',
            'Optional `defineStore()` from `@vue-static-template/use`',
          ],
          [
            '`useRouter` / `RouterLink`',
            'No client router; every route is real HTML',
            '`<a :href="href(...)">`',
          ],
          [
            '`useFetch` / `useAsyncData`',
            'Avoids runtime hydration cache layers',
            'Build-time top-level `await`, or browser `fetch()` / `useAsyncAction()`',
          ],
          [
            '`defineStaticData`',
            '`.ts` modules already run at build time',
            'Plain `src/data/*.ts` modules',
          ],
          [
            '`useHead`',
            'Head tags are emitted statically at build time',
            '`definePageMeta({ title, meta, links })`',
          ],
          [
            '`KeepAlive` / `Teleport` / `Suspense`',
            'Requires a persistent VDOM component tree',
            'Native `<dialog>`, `popover`, and `<details>`',
          ],
          [
            '`provide` / lifecycle hooks',
            'Implicit injection and mount lifecycles obscure static analysis',
            'Explicit props/emits; top-level script code runs on init',
          ],
        ],
      },
    },
  ],
}
