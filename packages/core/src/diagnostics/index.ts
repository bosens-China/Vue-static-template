import type { CompileDiagnostic } from '../types.js'

export const DOCS_BASE_URL = 'https://bosens-china.github.io/Vue-static-template'

export interface DiagnosticCatalogEntry {
  hint: string
  docsPath: string
}

export const DIAGNOSTIC_CATALOG: Readonly<Record<string, DiagnosticCatalogEntry>> = {
  UNSUPPORTED_VUE_IMPORT: {
    hint: "Import reactive primitives and macros from `'vite-plugin-vue-static'` (or `'@vue-static-template/core'` / `'@vue-static-template/node'`) instead; type-only `import type` from `'vue'` is allowed.",
    docsPath: '/docs/syntax.html',
  },
  NO_LIFECYCLE_HOOK: {
    hint: 'Remove lifecycle hooks and place browser setup logic directly at the top level of `<script setup lang="ts">`.',
    docsPath: '/docs/troubleshooting.html',
  },
  BANNED_VUE_API: {
    hint: 'Use `ref()`, `shallowRef()`, `computed()`, `watch()`, `watchEffect()`, and explicit props/emits instead.',
    docsPath: '/docs/syntax.html',
  },
  NO_INLINE_EVENT_ASSIGNMENT: {
    hint: 'Extract the assignment into a named handler function, e.g. `function handleAction() { count.value++ }` and bind `@click="handleAction"`.',
    docsPath: '/docs/syntax.html',
  },
  NO_ANONYMOUS_EVENT_HANDLER: {
    hint: 'Extract the callback into a named function and bind `@event="handler"` or `@event="handler(arg)"`.',
    docsPath: '/docs/syntax.html',
  },
  INVALID_EVENT_HANDLER: {
    hint: 'Bind a named function or parameterized call, e.g. `@click="handleClick"` or `@click="select(item.id)"`.',
    docsPath: '/docs/syntax.html',
  },
  UNSUPPORTED_EVENT_MODIFIER: {
    hint: 'Only `.prevent`, `.stop`, and `.once` event modifiers are supported.',
    docsPath: '/docs/syntax.html',
  },
  INVALID_DEFINE_PROPS: {
    hint: "Use Vue 3.5 type-based destructuring: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
    docsPath: '/api/macros.html',
  },
  INVALID_DEFINE_EMITS: {
    hint: 'Use type-based `defineEmits`, e.g. `const emit = defineEmits<{ change: [value: number] }>()`.',
    docsPath: '/api/macros.html',
  },
  NO_WITH_DEFAULTS: {
    hint: "Replace `withDefaults(defineProps<T>(), { ... })` with Vue 3.5 destructuring defaults: `const { title = 'Default' } = defineProps<T>()`.",
    docsPath: '/api/macros.html',
  },
  NO_OPTIONS_API: {
    hint: 'Rewrite the component using `<script setup lang="ts">` with top-level statements.',
    docsPath: '/docs/syntax.html',
  },
  NO_TOP_LEVEL_AWAIT: {
    hint: 'Move async data loading into a `.ts` static data module or `[param].paths.ts` and pass the result via props.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  NO_MULTI_DECLARATOR_MACRO: {
    hint: 'Declare each macro or reactive primitive in its own statement, e.g. `const a = ref(0); const b = ref(1);`.',
    docsPath: '/docs/syntax.html',
  },
  NO_ALIASED_MACRO_IMPORT: {
    hint: 'Import framework macros and reactive primitives directly without `as` aliases.',
    docsPath: '/docs/syntax.html',
  },
  NO_JSX: {
    hint: 'Write markup in `<template>` instead of JSX/TSX.',
    docsPath: '/docs/syntax.html',
  },
  INVALID_PAGE_META: {
    hint: "Pass a static object literal with `title`, `description`, `lang`, `canonical`, `meta`, or `links`, e.g. `definePageMeta({ title: 'Home' })`.",
    docsPath: '/api/macros.html',
  },
  NO_COMPONENT_IN_DYNAMIC_BLOCK: {
    hint: 'Move stateful components outside the dynamic `v-if`/`v-for` block, toggle with `v-show`, or use stateless/native elements inside the block.',
    docsPath: '/docs/syntax.html',
  },
  NO_DYNAMIC_COMPONENT: {
    hint: 'Replace `<component :is="...">` with explicit component tags guarded by `v-if` / `v-else-if`.',
    docsPath: '/docs/syntax.html',
  },
  NO_BUILTIN_COMPONENT: {
    hint: 'Replace Vue runtime built-in components with native HTML (`<dialog>`, `popover`), `v-show`, or CSS transitions.',
    docsPath: '/docs/troubleshooting.html',
  },
  NO_V_BIND_ALIAS: {
    hint: 'Use the `:attr="value"` shorthand instead of `v-bind:attr`.',
    docsPath: '/docs/syntax.html',
  },
  NO_V_ON_ALIAS: {
    hint: 'Use the `@event="handler"` shorthand instead of `v-on:event`.',
    docsPath: '/docs/syntax.html',
  },
  NO_V_SLOT_ALIAS: {
    hint: 'Use the `#name` shorthand instead of `v-slot:name` or `slot="name"`.',
    docsPath: '/docs/syntax.html',
  },
  NO_V_TEXT: {
    hint: 'Use mustache interpolation `{{ expr }}` instead of `v-text`.',
    docsPath: '/docs/syntax.html',
  },
  NO_V_MEMO: {
    hint: 'Remove `v-memo`; static subtrees are expanded at compile time automatically.',
    docsPath: '/docs/syntax.html',
  },
  NO_V_ONCE: {
    hint: 'Remove `v-once`; static data is expanded at compile time automatically.',
    docsPath: '/docs/syntax.html',
  },
  NO_CUSTOM_DIRECTIVE: {
    hint: 'Replace custom directives with explicit helper calls, `useTemplateRef()`, or native HTML attributes.',
    docsPath: '/docs/syntax.html',
  },
  NO_DYNAMIC_DIRECTIVE_ARG: {
    hint: 'Use static attribute, event, or slot names instead of dynamic `:[attr]` / `@[event]` / `#[slot]` syntax.',
    docsPath: '/docs/syntax.html',
  },
  SFC_PARSE_ERROR: {
    hint: 'Fix the SFC tag or template syntax error reported at the highlighted line.',
    docsPath: '/docs/syntax.html',
  },
  DUPLICATE_SCRIPT_BLOCK: {
    hint: 'Keep only one `<script setup lang="ts">` block per `.vue` file.',
    docsPath: '/docs/syntax.html',
  },
  REQUIRE_SCRIPT_SETUP_TS: {
    hint: 'Use `<script setup lang="ts">` as the only script block form.',
    docsPath: '/docs/syntax.html',
  },
  SCRIPT_PARSE_ERROR: {
    hint: 'Fix the TypeScript or JavaScript syntax error in `<script setup lang="ts">`.',
    docsPath: '/docs/syntax.html',
  },
  NO_STYLE_PREPROCESSOR: {
    hint: 'Remove the `lang` attribute and write modern native CSS (with optional UnoCSS).',
    docsPath: '/docs/css-and-unocss.html',
  },
  NO_STYLE_MODULE: {
    hint: 'Replace `<style module>` with `<style scoped>`.',
    docsPath: '/docs/css-and-unocss.html',
  },
  CODEGEN_SYNTAX_ERROR: {
    hint: 'Check template expressions and `<script setup lang="ts">` syntax near the highlighted line.',
    docsPath: '/docs/syntax.html',
  },
  MISSING_REQUIRED_PROP: {
    hint: 'Provide the missing prop in `.paths.*` / `compileFile({ props })`, mark it optional (`?`), or add a destructuring default.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  STRICT_STATIC_VIOLATION: {
    hint: 'Remove reactive state, event handlers, or client composables from this page, or adjust `strictStatic` / `diagnostics.rules`.',
    docsPath: '/api/vite-plugin.html',
  },
  UNKEYED_EDITABLE_V_FOR: {
    hint: 'Add a stable `:key` attribute (e.g. `:key="item.id"`) on dynamic `v-for` rows containing inputs.',
    docsPath: '/docs/syntax.html',
  },
  LARGE_INLINE_DATA: {
    hint: 'Move large datasets to a static `.json` endpoint under `src/pages/` and load it on demand with `fetch()`.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  BARE_SIDE_EFFECT_VENDOR: {
    hint: 'Split build-time Node.js helpers and browser utilities into separate `.ts` modules so bundlers do not retain side-effect vendor imports.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  ROUTE_CONFLICT: {
    hint: 'Rename conflicting page files or adjust `(group)` directories / `.paths` params so each route maps to a unique output HTML file.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  MISSING_PATHS_FILE: {
    hint: 'Create a sibling `[param].paths.ts`, `.paths.js`, or `.paths.json` exporting an array (or function) of `{ params, props?, meta? }`.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  BROKEN_STATIC_LINK: {
    hint: 'Update the link target to an existing route or static file, or disable with `diagnostics.rules.BROKEN_STATIC_LINK = "off"`.',
    docsPath: '/docs/layouts-and-routing.html',
  },
  MISSING_STATIC_ASSET: {
    hint: 'Verify the asset path exists under `public/` or is imported via ES `import` inside `<script setup lang="ts">`.',
    docsPath: '/docs/css-and-unocss.html',
  },
  EXTERNAL_COMPILE_ONLY_MACRO: {
    hint: 'Move `useId()`, `useTemplateRef()`, `usePage()`, `href()`, and `definePageMeta()` calls inside a `.vue` `<script setup lang="ts">` block.',
    docsPath: '/api/macros.html',
  },
  UNSUPPORTED_WATCH_FLUSH: {
    hint: "Omit `flush` (defaults to `'post'` microtask batching after synchronous DOM updates) or pass `flush: 'sync'`.",
    docsPath: '/api/macros.html',
  },
  INVALID_USE_PAGE: {
    hint: 'Call `const page = usePage()` with no arguments inside a `.vue` `<script setup lang="ts">` block.',
    docsPath: '/api/macros.html',
  },
  INVALID_FRONTMATTER: {
    hint: 'Ensure YAML frontmatter between leading `---` markers is valid YAML mapping keys to values.',
    docsPath: '/docs/layouts-and-routing.html',
  },
}

function expandLeadingTabs(
  line: string,
  tabWidth = 2,
): { text: string; mapColumn: (col: number) => number } {
  const expanded = line.replace(/\t/g, ' '.repeat(tabWidth))
  return {
    text: expanded,
    mapColumn(col: number) {
      let extra = 0
      const limit = Math.max(0, Math.min(col - 1, line.length))
      for (let i = 0; i < limit; i++) {
        if (line.charCodeAt(i) === 9) extra += tabWidth - 1
      }
      return col + extra
    },
  }
}

export function generateCodeFrame(
  source: string,
  line?: number,
  column?: number,
  contextLines = 1,
): string | undefined {
  if (!source || line === undefined || !Number.isInteger(line) || line < 1) return undefined
  const lines = source.split(/\r?\n/)
  if (line > lines.length) return undefined

  const start = Math.max(1, line - contextLines)
  const end = Math.min(lines.length, line + contextLines)
  const gutterWidth = String(end).length
  const out: string[] = []

  for (let current = start; current <= end; current++) {
    const rawLine = lines[current - 1] ?? ''
    const { text, mapColumn } = expandLeadingTabs(rawLine)
    const num = String(current).padStart(gutterWidth, ' ')
    out.push(`${num} | ${text}`)
    if (current === line && column !== undefined && column >= 1) {
      const caretCol = Math.min(mapColumn(column), text.length + 1)
      const pad = ' '.repeat(Math.max(0, caretCol - 1))
      out.push(`${' '.repeat(gutterWidth)} | ${pad}^`)
    }
  }
  return out.join('\n')
}

export function enrichCompileDiagnostic(
  diagnostic: CompileDiagnostic,
  source?: string,
): CompileDiagnostic {
  const entry = DIAGNOSTIC_CATALOG[diagnostic.code]
  const frame =
    diagnostic.frame ??
    (source !== undefined
      ? generateCodeFrame(source, diagnostic.line, diagnostic.column)
      : undefined)
  const hint = diagnostic.hint ?? entry?.hint
  const docsUrl = diagnostic.docsUrl ?? (entry ? `${DOCS_BASE_URL}${entry.docsPath}` : undefined)
  return {
    ...diagnostic,
    ...(frame !== undefined ? { frame } : {}),
    ...(hint !== undefined ? { hint } : {}),
    ...(docsUrl !== undefined ? { docsUrl } : {}),
  }
}

export function formatCompileDiagnostic(diagnostic: CompileDiagnostic): string {
  const loc =
    diagnostic.line !== undefined
      ? `:${diagnostic.line}${diagnostic.column !== undefined ? `:${diagnostic.column}` : ''}`
      : ''
  const parts = [`[${diagnostic.code}] ${diagnostic.file}${loc}\n${diagnostic.message}`]
  if (diagnostic.frame) parts.push(`\n${diagnostic.frame}`)
  if (diagnostic.hint) parts.push(`Hint: ${diagnostic.hint}`)
  if (diagnostic.docsUrl) parts.push(`Docs: ${diagnostic.docsUrl}`)
  return parts.join('\n')
}

export { checkSfc, type CheckSfcOptions, type CheckSfcResult } from './check-sfc.js'
