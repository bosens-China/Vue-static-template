# `@vue-static-template/eslint-plugin`

Standalone ESLint Flat Config plugin for Vue Static Template. It bridges directly to `@vue-static-template/core` diagnostics (`checkSfc` and `scanModuleMetadata`) with zero duplicated grammar logic and zero `eslint-plugin-vue` bundling.

## Features

- Built-in `.vue` passthrough parser (`vueParser`) so ESLint 9+ lints `**/*.vue` files out of the box with no extra parser dependencies.
- Also compatible with projects that already configure `vue-eslint-parser` (rules read `context.sourceCode.text`).
- Single source of truth for compile-time diagnostics and fix hints.

## Rules

| Rule                                   | Files                  | Source                 | Description                                                                                                                                                                                                                                                                                                               |
| -------------------------------------- | ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vue-static/valid-sfc`                 | `**/*.vue`             | `checkSfc()`           | Reports Vue Static Template SFC validation errors and warnings with accurate ranges, fix hints, safe `--fix` autofixes (`UNSUPPORTED_VUE_IMPORT`, bare `<script setup>`, legacy `v-bind:`/`v-on:`/`v-slot:`, multi-declarator macros), and editor Quick Fix suggestions (`flush: 'pre'`, `lang="js"`, `v-once`/`v-memo`). |
| `vue-static/no-external-compile-macro` | `**/*.{ts,mts,js,mjs}` | `scanModuleMetadata()` | Reports runtime imports of compile-time-only macros (`usePage`, `href`, `definePageMeta`, `useId`, `useTemplateRef`, `defineProps`, `defineEmits`, `defineSlots`) outside `.vue` files with removal Quick Fix suggestions.                                                                                                |

## Usage

```js
// eslint.config.mjs
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import vueStaticEslint from '@vue-static-template/eslint-plugin'

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vueStaticEslint.configs.recommended,
]
```

If you already use `vue-eslint-parser` and `eslint-plugin-vue`, put your `vue-static/valid-sfc` rule after their config or enable it directly:

```js
import vueStaticEslint from '@vue-static-template/eslint-plugin'

export default [
  {
    files: ['**/*.vue'],
    plugins: { 'vue-static': vueStaticEslint },
    rules: { 'vue-static/valid-sfc': 'error' },
  },
]
```

## License

[MIT](../../LICENSE)
