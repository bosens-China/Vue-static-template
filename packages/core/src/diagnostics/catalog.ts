export const DOCS_BASE_URL = 'https://bosens-china.github.io/Vue-static-template'

export interface DiagnosticCatalogEntry {
  hint: string
  docsPath: string
}

const RAW_DIAGNOSTIC_CATALOG = {
  UNSUPPORTED_VUE_IMPORT: {
    hint: "Import reactive primitives and macros from `'vite-plugin-vue-static'` (or `'@vue-static-template/core'`, `'@vue-static-template/core/reactivity'`, or `'@vue-static-template/node'`). Import types with `import type { Ref }` or an inline modifier (`import { ref, type Ref }`); type-only imports from `'vue'` are allowed.",
    docsPath: '/framework/docs/syntax.html',
  },
  NO_LIFECYCLE_HOOK: {
    hint: 'Remove lifecycle hooks and place browser setup logic directly at the top level of `<script setup lang="ts">`.',
    docsPath: '/framework/docs/troubleshooting.html',
  },
  BANNED_VUE_API: {
    hint: 'Use `ref()`, `shallowRef()`, `computed()`, `watch()`, `watchEffect()`, and explicit props/emits instead.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_INLINE_EVENT_ASSIGNMENT: {
    hint: 'Extract the assignment into a named handler function, e.g. `function handleAction() { count.value++ }` and bind `@click="handleAction"`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_ANONYMOUS_EVENT_HANDLER: {
    hint: 'Extract the callback into a named function and bind `@event="handler"` or `@event="handler(arg)"`.',
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_EVENT_HANDLER: {
    hint: 'Bind a named function or parameterized call, e.g. `@click="handleClick"` or `@click="select(item.id)"`.',
    docsPath: '/framework/docs/syntax.html',
  },
  UNSUPPORTED_EVENT_MODIFIER: {
    hint: 'Only `.prevent`, `.stop`, and `.once` event modifiers are supported.',
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_DEFINE_PROPS: {
    hint: "Use Vue 3.5 type-based destructuring: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
    docsPath: '/framework/api/sfc-macros.html#define-props',
  },
  INVALID_DEFINE_EMITS: {
    hint: "Use type-based `defineEmits` with string-literal event names (e.g. `const emit = defineEmits<{ change: [value: number] }>()` and `emit('change', 1)`). Passing `emit` as a value or using dynamic event names is not supported.",
    docsPath: '/framework/api/sfc-macros.html#define-emits',
  },
  INVALID_DEFINE_MODEL: {
    hint: "Bind `defineModel()` to a top-level `const` identifier using an optional static string name and `{ default, required }` options, e.g. `const model = defineModel<string>({ default: '' })` or `const open = defineModel<boolean>('open', { default: false })`. Array destructuring (`[model, modifiers]`) and `get`/`set` transformers are not supported.",
    docsPath: '/framework/api/sfc-macros.html#define-model',
  },
  NO_WITH_DEFAULTS: {
    hint: "Replace `withDefaults(defineProps<T>(), { ... })` with Vue 3.5 destructuring defaults: `const { title = 'Default' } = defineProps<T>()`.",
    docsPath: '/framework/api/sfc-macros.html#define-props',
  },
  NO_OPTIONS_API: {
    hint: 'Rewrite the component using `<script setup lang="ts">` with top-level statements.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_TOP_LEVEL_AWAIT: {
    hint: 'Move async loading into a `.ts` static data module (e.g. `src/data/posts.ts` with `export const data = await ...` and `import { data }`), or into `[param].paths.ts` for dynamic routes.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  NO_MULTI_DECLARATOR_MACRO: {
    hint: 'Declare each macro or reactive primitive in its own statement, e.g. `const a = ref(0); const b = ref(1);`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_ALIASED_MACRO_IMPORT: {
    hint: 'Import framework macros and reactive primitives directly without `as` aliases.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_JSX: {
    hint: 'Write markup in `<template>` instead of JSX/TSX.',
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_PAGE_META: {
    hint: "Pass a static object literal with `title`, `description`, `lang`, `canonical`, `meta`, `links`, or `locales` (`false` or string literal array), e.g. `definePageMeta({ title: 'Home' })`.",
    docsPath: '/framework/api/page-macros.html#define-page-meta',
  },
  STATIC_LANG_ON_MULTILOCALE_PAGE: {
    hint: 'Remove the hardcoded `lang` in `definePageMeta()` so `i18n` injects the active locale automatically, or derive it dynamically from `usePage().locale` (e.g. `lang: locale === "en" ? "en" : "zh-CN"`).',
    docsPath: '/framework/api/page-macros.html#define-page-meta',
  },
  INVALID_ASYNC_COMPONENT: {
    hint: "Declare a top-level `const Comp = defineAsyncComponent({ loader: () => import('./Comp.vue'), hydrate: hydrateOnVisible() })` using a static string-literal `import(...)` and `hydrateOnVisible` / `hydrateOnIdle` / `hydrateOnInteraction` / `hydrateOnMediaQuery` (no SPA-only options like `loadingComponent`, `errorComponent`, `delay`, `timeout`, or `suspensible`).",
    docsPath: '/framework/api/dom-and-async.html#define-async-component',
  },
  NO_COMPONENT_IN_DYNAMIC_BLOCK: {
    hint: 'Move stateful components outside the dynamic `v-if`/`v-for` block, toggle with `v-show`, or use stateless/native elements inside the block.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_DYNAMIC_COMPONENT: {
    hint: 'Replace `<component :is="...">` with explicit component tags guarded by `v-if` / `v-else-if`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_BUILTIN_COMPONENT: {
    hint: 'Replace Vue runtime built-in components with native HTML (`<dialog>`, `popover`), `v-show`, or CSS transitions.',
    docsPath: '/framework/docs/troubleshooting.html',
  },
  NO_V_BIND_ALIAS: {
    hint: 'Use the `:attr="value"` shorthand instead of `v-bind:attr`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_V_ON_ALIAS: {
    hint: 'Use the `@event="handler"` shorthand instead of `v-on:event`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_V_SLOT_ALIAS: {
    hint: 'Use the `#name` shorthand instead of `v-slot:name` or `slot="name"`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_V_TEXT: {
    hint: 'Use mustache interpolation `{{ expr }}` instead of `v-text`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_V_MEMO: {
    hint: 'Remove `v-memo`; static subtrees are expanded at compile time automatically.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_V_ONCE: {
    hint: 'Remove `v-once`; static data is expanded at compile time automatically.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_CUSTOM_DIRECTIVE: {
    hint: 'Replace custom directives with explicit helper calls, `useTemplateRef()`, or native HTML attributes.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_DYNAMIC_DIRECTIVE_ARG: {
    hint: 'Use static attribute, event, or slot names instead of dynamic `:[attr]` / `@[event]` / `#[slot]` syntax.',
    docsPath: '/framework/docs/syntax.html',
  },
  SFC_PARSE_ERROR: {
    hint: 'Fix the SFC tag or template syntax error reported at the highlighted line.',
    docsPath: '/framework/docs/syntax.html',
  },
  DUPLICATE_SCRIPT_BLOCK: {
    hint: 'Keep only one `<script setup lang="ts">` block per `.vue` file.',
    docsPath: '/framework/docs/syntax.html',
  },
  REQUIRE_SCRIPT_SETUP_TS: {
    hint: 'Use `<script setup lang="ts">` as the only script block form.',
    docsPath: '/framework/docs/syntax.html',
  },
  SCRIPT_PARSE_ERROR: {
    hint: 'Fix the TypeScript or JavaScript syntax error in `<script setup lang="ts">`.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_STYLE_PREPROCESSOR: {
    hint: 'Remove the `lang` attribute and write modern native CSS (with optional UnoCSS).',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  NO_STYLE_MODULE: {
    hint: 'Replace `<style module>` with `<style scoped>` and use standard class selectors.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  NO_CSS_V_BIND: {
    hint: 'Replace CSS `v-bind(value)` with an inline CSS custom property, e.g. `:style="{ \'--color\': color }"` and `var(--color)` in `<style>`.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  INVALID_COMPUTED: {
    hint: 'Pass a single getter function to `computed()`, e.g. `const doubled = computed(() => count.value * 2)`. Writable `computed({ get, set })` is not supported; use a getter plus a setter function.',
    docsPath: '/framework/api/reactivity-core.html#computed',
  },
  INVALID_TEMPLATE_REF: {
    hint: 'Pass a static string literal to `useTemplateRef()`, e.g. `const inputRef = useTemplateRef(\'inputEl\')` with `<input ref="inputEl" />`.',
    docsPath: '/framework/api/dom-and-async.html#use-template-ref',
  },
  INVALID_V_MODEL: {
    hint: 'Bind `v-model` to a declared `ref()` identifier (e.g. `v-model="name"` or `v-model:open="isOpen"` on a child component).',
    docsPath: '/framework/docs/syntax.html',
  },
  UNSUPPORTED_V_MODEL_MODIFIER: {
    hint: 'Use only `.trim`, `.number`, or `.lazy` modifiers on native `v-model`.',
    docsPath: '/framework/docs/syntax.html',
  },
  UNSUPPORTED_COMPONENT_V_MODEL: {
    hint: "Declare the prop and `update:<name>` emit in the child component (e.g. `defineProps<{ open?: boolean }>()` and `defineEmits<{ 'update:open': [value: boolean] }>()`).",
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_V_FOR: {
    hint: 'Use `v-for="item in items"` or `v-for="(item, index) in items"` with a valid iteration source expression.',
    docsPath: '/framework/docs/syntax.html',
  },
  NO_DYNAMIC_SLOT_NAME: {
    hint: 'Use static slot names (e.g. `#header` or `#default`) instead of dynamic `#[name]`.',
    docsPath: '/framework/docs/syntax.html',
  },
  STATIC_CHILD_DYNAMIC_PROP: {
    hint: 'Pass a compile-time static value to this static child component, or add `ref`/`computed`/event reactivity inside the child.',
    docsPath: '/framework/docs/syntax.html',
  },
  COMPONENT_NOT_FOUND: {
    hint: 'Verify the `.vue` component import path and filename casing relative to the current SFC.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  LOCAL_MODULE_NOT_FOUND: {
    hint: 'Verify the imported `.ts`/`.js` module path exists and is resolvable from the current SFC.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  STATIC_DATA_NOT_FOUND: {
    hint: 'Verify the imported static data file (`.json`/`.ts`/`.js`) exists relative to the current SFC or alias.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  STYLE_IMPORT_NOT_FOUND: {
    hint: 'Verify the imported `.css` file exists relative to the current SFC or configured alias.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  STATIC_ASSET_NOT_FOUND: {
    hint: 'Verify the imported static asset exists relative to the current SFC or move it into `public/`.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  RESOLVER_REQUIRED: {
    hint: 'Pass a `StaticDataResolver` to `compilePage()`, or use `compileFile()` / `vite-plugin-vue-static` to compile SFCs with imports.',
    docsPath: '/framework/api/core.html#compile-page',
  },
  NON_SERIALIZABLE_STATIC_VALUE: {
    hint: 'Keep static data passed into templates/browser code JSON-serializable (plain objects, arrays, strings, numbers, booleans, null).',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  UNSUPPORTED_VITE_IMPORT: {
    hint: 'Move `virtual:` or `?worker`/`?sharedworker`/`?init` imports into a local `.ts` module under `src/utils/` and import the helper.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  UNSUPPORTED_CSS_IMPORT: {
    hint: "Use side-effect `import './styles.css'` for shared CSS, or append `?raw`, `?url`, or `?inline`.",
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  UNSUPPORTED_ASSET_NAMED_IMPORT: {
    hint: "Use default import `import assetUrl from './logo.png'` instead of named imports.",
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  UNRESOLVABLE_RUNTIME_IMPORT: {
    hint: 'Ensure the local `.ts`/`.js` utility module exists and exports the referenced runtime helper.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  INVALID_EXPRESSION: {
    hint: 'Fix the JavaScript/TypeScript syntax error in the template expression.',
    docsPath: '/framework/docs/syntax.html',
  },
  STATIC_EVAL_ERROR: {
    hint: "Ensure compile-time template expressions only read props, static imports, `usePage()`, or pure JS values. For browser-only values (`window`, `localStorage`, etc.), declare `const state = ref('default')` + top-level browser assignment or wrap them in a `useXxx()` composable.",
    docsPath: '/framework/docs/troubleshooting.html',
  },
  INVALID_DESTRUCTURE: {
    hint: 'Use a simple identifier or flat object destructuring pattern compatible with static compile-time evaluation.',
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_ROUTE_SEGMENT: {
    hint: 'Rename the content file to remove `[param]` brackets, or use a `.vue` page with a sibling `.paths.ts`.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  MISSING_PAGES_DIR: {
    hint: 'Create the configured `pagesDir` (default `src/pages/`) with at least one `.vue` or `.md` page.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  LARGE_IMAGE_ASSET: {
    hint: 'Compress the image to WebP/AVIF, add explicit `width`/`height` attributes, and use `loading="lazy"` for below-the-fold media.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  MISSING_IMAGE_DIMENSIONS: {
    hint: 'Add explicit integer `width` and `height` attributes on the `<img>`, or enable `imageDimensions: true` to auto-fill local image dimensions.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  OVERSIZED_IMAGE_DIMENSIONS: {
    hint: 'Resize the image to match its rendered size (typically <= 2x display width) to reduce memory usage and decode time.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  CODEGEN_SYNTAX_ERROR: {
    hint: 'Check template expressions and `<script setup lang="ts">` syntax near the highlighted line.',
    docsPath: '/framework/docs/syntax.html',
  },
  MISSING_REQUIRED_PROP: {
    hint: 'Provide the missing prop in `.paths.*` / `compileFile({ props })`, mark it optional (`?`), or add a destructuring default.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  STRICT_STATIC_VIOLATION: {
    hint: 'Remove reactive state, event handlers, or client composables from this page, or adjust `strictStatic` / `diagnostics.rules`.',
    docsPath: '/framework/api/vite-plugin.html#vue-static',
  },
  UNKEYED_EDITABLE_V_FOR: {
    hint: 'Add a stable `:key` attribute (e.g. `:key="item.id"`) on dynamic `v-for` rows containing inputs.',
    docsPath: '/framework/docs/syntax.html',
  },
  LARGE_INLINE_DATA: {
    hint: 'Move large datasets to a static `.json` endpoint under `src/pages/` and load it on demand with `fetch()`.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  LARGE_PAGE_SCRIPT: {
    hint: 'Keep large static datasets out of client-side reactive code (`computed`, handlers) or move them into a static `.json.ts` endpoint loaded on demand via `fetch()`.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  BARE_SIDE_EFFECT_VENDOR: {
    hint: 'Split build-time Node.js helpers and browser utilities into separate `.ts` modules so bundlers do not retain side-effect vendor imports.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  ROUTE_CONFLICT: {
    hint: 'Rename conflicting page files or adjust `(group)` directories / `.paths` params so each route maps to a unique output HTML file.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  MISSING_PATHS_FILE: {
    hint: 'Create a sibling `[param].paths.ts`, `.paths.js`, or `.paths.json` exporting an array (or function) of `{ params, props?, meta? }`.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  BROKEN_STATIC_LINK: {
    hint: 'Update the link target to an existing route or static file, or disable with `diagnostics.rules.BROKEN_STATIC_LINK = "off"`.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  MISSING_STATIC_ASSET: {
    hint: 'Verify the asset path exists under `public/` or is imported via ES `import` inside `<script setup lang="ts">`.',
    docsPath: '/framework/docs/css-and-unocss.html',
  },
  EXTERNAL_COMPILE_ONLY_MACRO: {
    hint: 'Move `useId()`, `useTemplateRef()`, `usePage()`, `href()`, `definePageMeta()`, `defineAsyncComponent()`, and `hydrateOn*()` calls inside a `.vue` `<script setup lang="ts">` block.',
    docsPath: '/framework/api/reactivity-utilities.html#imports-and-client-types',
  },
  UNSUPPORTED_WATCH_FLUSH: {
    hint: "Omit `flush` (defaults to `'post'` microtask batching after synchronous DOM updates) or pass `flush: 'sync'`.",
    docsPath: '/framework/api/reactivity-core.html#watch',
  },
  INVALID_USE_PAGE: {
    hint: 'Declare `const page = usePage()` or single-level object destructuring `const { locale } = usePage()` with no arguments at top level of `<script setup lang="ts">`.',
    docsPath: '/framework/api/page-macros.html#use-page',
  },
  INVALID_HREF_USAGE: {
    hint: 'Call `href(route, params?)` or `href.locale(targetLocale, route, params?)` directly instead of passing, aliasing, or destructuring `href` / `href.locale` (e.g. avoid `const { locale } = href`).',
    docsPath: '/framework/api/page-macros.html#href',
  },
  INVALID_FRONTMATTER: {
    hint: 'Ensure YAML frontmatter between leading `---` markers is valid YAML mapping keys to values.',
    docsPath: '/framework/docs/layouts-and-routing.html',
  },
  UNKNOWN_PAGE_PROPERTY: {
    hint: 'Use a valid `PageContext` key from `usePage()`: `pathname`, `route`, `params`, `rootPrefix`, `base`, `site`, `url`, `meta`, `frontmatter`, `headings`, `locale`, `locales`, `defaultLocale`, or `alternates`.',
    docsPath: '/framework/api/page-macros.html#use-page',
  },
  UNIMPORTED_COMPONENT: {
    hint: 'Import the `.vue` component in `<script setup lang="ts">` (e.g. `import MyCard from "./MyCard.vue"`) or check the tag spelling.',
    docsPath: '/framework/docs/syntax.html',
  },
  UNDECLARED_TEMPLATE_IDENTIFIER: {
    hint: 'Declare the identifier in `<script setup lang="ts">`, destructure it from `defineProps<...>()`, or import it before referencing it in `<template>`.',
    docsPath: '/framework/docs/syntax.html',
  },
  UNMATCHED_TEMPLATE_REF: {
    hint: 'Add a matching `ref="..."` attribute to the target element in `<template>`, or update the string key passed to `useTemplateRef()`.',
    docsPath: '/framework/api/dom-and-async.html#use-template-ref',
  },
  UNUSED_COMPONENT_IMPORT: {
    hint: 'Render the imported component in `<template>` or remove the unused `.vue` import from `<script setup lang="ts">`.',
    docsPath: '/framework/docs/syntax.html',
  },
  UNUSED_SCRIPT_BINDING: {
    hint: 'Use the `ref`, `computed`, or function in `<template>` / `<script>`, remove it, or prefix its name with `_` if intentionally unused.',
    docsPath: '/framework/docs/syntax.html',
  },
  INVALID_TEMPLATE_STRUCTURE: {
    hint: 'Fix the template structure issue: remove duplicate attributes, pair `v-else` / `v-else-if` with a preceding `v-if`, fill empty directive expressions, and avoid nesting `<a>` in `<a>` or `<button>` in `<button>`.',
    docsPath: '/framework/docs/syntax.html',
  },
  MISSING_VUE_STATIC_PLUGIN: {
    hint: 'Register `vueStatic()` in your Vite config plugins, e.g. `export default defineConfig({ plugins: [vueStatic()] })`, or pass `--config <file>` pointing to it.',
    docsPath: '/framework/api/vite-plugin.html#vue-static',
  },
  UNKNOWN_DIAGNOSTIC_RULE: {
    hint: 'Check the diagnostic code spelling in `diagnostics.rules` against the documented diagnostic codes.',
    docsPath: '/framework/api/diagnostics-and-cli.html#diagnostics-rules',
  },
} as const satisfies Record<string, DiagnosticCatalogEntry>

export type DiagnosticCatalogCode = keyof typeof RAW_DIAGNOSTIC_CATALOG

export const DIAGNOSTIC_CATALOG: Readonly<Record<string, DiagnosticCatalogEntry>> =
  RAW_DIAGNOSTIC_CATALOG
