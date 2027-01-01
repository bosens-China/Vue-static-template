---
title: Theming & Typography
group: Guides
summary: Three-layer native CSS design tokens (--ui-* to --lu-*), auto/light/dark color modes, lightweight useColorMode(), buildThemeInitScript(), LuConfigProvider, and prose.css.
---

## Three-Layer CSS Design Tokens

All 54 components read from three layers of native CSS custom properties so global theming and local overrides work through plain CSS inheritance (**0 B JS**):

```text
Layer 1 · Global Tokens (--ui-*)      Brand palette, semantic colors, radii, control height, font size, spacing, timing
   ↓ CSS inheritance & var()
Layer 2 · Semantic Tokens (--ui-*)    Canvas & overlay surfaces, heading/body/muted ink, borders, focus ring, selected state
   ↓ var(--lu-xxx, var(--ui-yyy, fallback))
Layer 3 · Component Tokens (--lu-*)   Per-component size, radius, padding, and surface overrides
```

- **Override `--ui-*`**: Updates brand color, radius, control height, and dark surfaces across every component at once.
- **Override `--lu-*`**: Adjusts only one component (for example `--lu-button-radius: 999px` for pill buttons without affecting inputs).
- **Derived variables**: `--ui-focus-ring` and `--ui-list-selected` derive from `--ui-blue` on `:root` and `html.dark`. For scoped subtrees with a different brand color, use `<LuConfigProvider primary-color="...">` so derived tokens update together.

## Auto / Light / Dark Mode with useTheme()

`useTheme()` defaults to **`auto`** (following system preference), supports `auto` / `light` / `dark`, mirrors state onto `<html>` via `class="dark"`, `data-theme`, `data-lu-theme`, and `data-theme-mode`, and persists under `localStorage` key `lulu-theme-mode`.

```vue
<script setup lang="ts">
import { useTheme } from '@vue-static-template/lulu/composables/useTheme'
import type { LuThemeMode } from '@vue-static-template/lulu/types'

const { mode, isDark, setMode, toggleDark, toggleMode, selectPreset, setRadius, resetTheme } =
  useTheme()

function switchMode(next: LuThemeMode) {
  setMode(next)
}
</script>

<template>
  <button type="button" @click="toggleDark">Toggle theme ({{ isDark ? 'Dark' : 'Light' }})</button>
  <button type="button" @click="toggleMode">Mode: {{ mode }}</button>
  <button type="button" @click="switchMode('auto')">System</button>
</template>
```

| Name           | Type                          | Description                                                            |
| :------------- | :---------------------------- | :--------------------------------------------------------------------- |
| `mode`         | `Ref<LuThemeMode>`            | Active mode (`'auto' \| 'light' \| 'dark'`)                            |
| `isDark`       | `ComputedRef<boolean>`        | Whether dark mode is currently effective                               |
| `setMode`      | `(next: LuThemeMode) => void` | Switch to a specific theme mode                                        |
| `toggleDark`   | `() => void`                  | Flip immediately between `light` and `dark`                            |
| `toggleMode`   | `() => void`                  | Cycle through `auto -> light -> dark`                                  |
| `selectPreset` | `(presetId: string) => void`  | Apply a built-in brand preset (`'lulu-blue'`, `'emerald'`, `'indigo'`) |
| `setRadius`    | `(px: number) => void`        | Update global base radius `--ui-radius`                                |
| `resetTheme`   | `() => void`                  | Clear custom overrides and reset to `auto`                             |

## Zero-Flash Hydration: buildThemeInitScript()

To prevent a flash of light theme before scripts load on static multi-page sites, inject `buildThemeInitScript()` (or `buildColorModeInitScript()`) into every page's `<head>` via Vite `transformIndexHtml`:

```ts
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'

function injectThemeInitScript(): Plugin {
  return {
    name: 'site-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildThemeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  plugins: [injectThemeInitScript(), vueStatic()],
})
```

## Lightweight Color Mode: utils/color-mode & useColorMode()

If a blog or docs site **only needs `auto` / `light` / `dark` switching** (no accent presets or CSS snippet builder), use the lighter entry points to keep `LU_THEME_PRESETS` out of your bundle. They share the same `lulu-theme-mode` storage key, `html.dark` / `data-theme*` attributes, and `lulu-theme-updated` event as `useTheme()`:

- **Zero-reactivity DOM helper (`@vue-static-template/lulu/utils/color-mode`)**: Binds clicks, system preference, and cross-tab sync with no reactivity runtime, paired with the minimal `buildColorModeInitScript()` `<head>` script.

```ts
import {
  bindColorModeToggle,
  buildColorModeInitScript,
} from '@vue-static-template/lulu/utils/color-mode'

const cleanup = bindColorModeToggle(document.querySelector('#theme-btn'), {
  behavior: 'toggleDark', // or 'cycle' (auto -> light -> dark)
})
```

- **Lightweight composable (`@vue-static-template/lulu/composables/useColorMode`)**: Exposes `mode`, `resolvedMode`, `isDark`, `modeLabel`, `setMode`, `toggleMode`, and `toggleDark` for reactive UI bindings.

```vue
<script setup lang="ts">
import { useColorMode } from '@vue-static-template/lulu/composables/useColorMode'

const { modeLabel, isDark, toggleDark, toggleMode } = useColorMode()
</script>

<template>
  <button type="button" @click="toggleDark">{{ isDark ? 'Dark' : 'Light' }}</button>
  <button type="button" @click="toggleMode">{{ modeLabel }}</button>
</template>
```

## Global CSS Overrides & Core Tokens

Load your custom stylesheet after `@vue-static-template/lulu/tokens.css` to customize your brand with **0 B JS**:

```css
/* theme.css — import after tokens.css */
:root {
  --ui-blue: #109966;
  --ui-dark-blue: #0a754d;
  --ui-radius: 6px;
  --ui-component-height: 38px;
  --ui-font: 14px;
  --lu-button-radius: 999px;
}

html.dark {
  --ui-blue: #34d399;
  --ui-dark-blue: #10b981;
  --ui-page-bg: #09090b;
  --ui-white: #111113;
}
```

| Token                   | Light Default | Dark Default | Purpose                                                                      |
| :---------------------- | :------------ | :----------- | :--------------------------------------------------------------------------- |
| `--ui-blue`             | `#2a80eb`     | `#3b82f6`    | Brand accent for primary buttons, links, active states, and focus highlights |
| `--ui-dark-blue`        | `#0057c3`     | `#60a5fa`    | Hover and active brand accent                                                |
| `--ui-green`            | `#1cad70`     | `#22c55e`    | Success semantic color                                                       |
| `--ui-orange`           | `#f59b00`     | `#f59e0b`    | Warning semantic color                                                       |
| `--ui-red`              | `#eb4646`     | `#ef4444`    | Danger and error semantic color                                              |
| `--ui-page-bg`          | `#ffffff`     | `#09090b`    | Root page canvas background                                                  |
| `--ui-white`            | `#ffffff`     | `#111113`    | Surface background for cards, drawers, dialogs, and controls                 |
| `--ui-light`            | `#f7f9fa`     | `#131316`    | Subtle surface for sidebars and table headers                                |
| `--ui-heading`          | `#1e2433`     | `#fafafa`    | Heading and emphasis text color                                              |
| `--ui-dark`             | `#4c5161`     | `#d4d4d8`    | Default body text color                                                      |
| `--ui-gray`             | `#767f90`     | `#a1a1aa`    | Muted caption and placeholder color                                          |
| `--ui-border`           | `#dcdfe6`     | `#27272a`    | Primary control and container border                                         |
| `--ui-light-border`     | `#ebeef2`     | `#1c1c20`    | Divider and subtle border color                                              |
| `--ui-radius`           | `6px`         | inherited    | Global base border radius                                                    |
| `--ui-component-height` | `40px`        | inherited    | Base height for buttons, inputs, and selects                                 |
| `--ui-font`             | `14px`        | inherited    | Base component font size                                                     |
| `--ui-space`            | `12px`        | inherited    | Default component spacing                                                    |
| `--ui-animate-time`     | `0.2s`        | inherited    | Transition duration                                                          |

## Local Overrides: LuConfigProvider

`<LuConfigProvider>` writes inline CSS variables and `data-lu-theme` directly on its wrapper element (**strictly 0 B JS**), deriving `--ui-dark-blue`, `--ui-focus-ring`, and `--ui-list-selected` automatically when `primary-color` is passed:

```vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import type { LuConfigOptions } from '@vue-static-template/lulu/types'

const compactTokens: LuConfigOptions['tokens'] = {
  '--lu-button-radius': '999px',
  '--lu-input-padding-x': '10px',
}
</script>

<template>
  <LuConfigProvider
    theme="dark"
    size="sm"
    :radius="6"
    primary-color="#109966"
    motion="fast"
    :tokens="compactTokens"
    surface
  >
    <LuButton variant="primary">Compact pill button</LuButton>
    <LuInput placeholder="Scoped dark compact input" />
  </LuConfigProvider>
</template>
```

See [LuConfigProvider](./lu-config-provider.html) for more nested theme and density examples.

## Markdown Typography & API Tables: prose.css

For Markdown docs sites and blogs, import `@vue-static-template/lulu/prose.css` alongside [LuProse](./lu-prose.html), [LuCodeBlock](./lu-code-block.html), [LuToc](./lu-toc.html), and [LuPager](./lu-pager.html):

```vue
<script setup lang="ts">
import '@vue-static-template/lulu/prose.css'
import LuProse from '@vue-static-template/lulu/LuProse.vue'
</script>

<template>
  <LuProse :html="articleHtml" :copyable="true" :zoomable="true" />
</template>
```

- **Article typography**: Heading scale, hover anchors, `scroll-margin-top`, blockquotes, task lists, footnotes, and `<details>`.
- **Dual-theme code blocks**: Supports Shiki `github-light` / `github-dark` (`defaultColor: false`) and `.md-code-wrap` copy buttons.
- **Responsive tables**: Data tables scroll horizontally with sticky first columns on mobile (`<= 768px`); API tables with `.md-table--api` reflow into stacked cards in pure CSS (0 B JS).
