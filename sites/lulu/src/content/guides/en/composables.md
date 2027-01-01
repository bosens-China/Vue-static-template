---
title: Composables & Utilities
group: Guides
summary: Reference for the 4 built-in composables (useTheme, useColorMode, useClipboard, useLightTip) and zero-reactivity ./utils/* DOM helpers.
---

## Built-in Composables

All composables are imported on demand by subpath and share the single lightweight `@vue-static-template/core/reactivity` runtime:

| Subpath                                              | Export           | Best For                                                                  |
| :--------------------------------------------------- | :--------------- | :------------------------------------------------------------------------ |
| `@vue-static-template/lulu/composables/useTheme`     | `useTheme()`     | Auto/light/dark mode, accent presets, border radius, and density controls |
| `@vue-static-template/lulu/composables/useColorMode` | `useColorMode()` | Lightweight `auto` / `light` / `dark` switching without presets           |
| `@vue-static-template/lulu/composables/useClipboard` | `useClipboard()` | Clipboard copy with automatic `copied` reset and fallback                 |
| `@vue-static-template/lulu/composables/useLightTip`  | `useLightTip()`  | Imperative top toast notifications from event handlers                    |

### Copy & Toast Notification Example

```vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { useClipboard } from '@vue-static-template/lulu/composables/useClipboard'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const { copied, copy } = useClipboard({ timeout: 1500 })
const tip = useLightTip()

async function handleCopy() {
  const ok = await copy('pnpm add @vue-static-template/lulu')
  tip.show(ok ? 'Install command copied' : 'Copy failed', ok ? 'success' : 'danger')
}
</script>

<template>
  <LuButton variant="primary" @click="handleCopy">
    {{ copied ? 'Copied' : 'Copy install command' }}
  </LuButton>
</template>
```

## Zero-Reactivity DOM Utilities (./utils/*)

Keep pages strictly in the **0 B reactivity kernel** tier by importing pure DOM helpers directly:

| Subpath                   | Key Exports                                                            | Purpose                                                          |
| :------------------------ | :--------------------------------------------------------------------- | :--------------------------------------------------------------- |
| `./utils/color-mode`      | `buildColorModeInitScript()`, `bindColorModeToggle()`                  | Anti-FOUC `<head>` script and vanilla color-mode toggle          |
| `./utils/theme`           | `buildThemeInitScript()`, `LU_THEME_PRESETS`, `buildThemeCssSnippet()` | Anti-FOUC script with preset restoration and CSS snippet builder |
| `./utils/clipboard`       | `copyText()`                                                           | Standalone clipboard helper                                      |
| `./utils/light-tip`       | `showLightTip()`                                                       | Imperative toast without mounting a component                    |
| `./utils/icons`           | `LU_ICON_PATHS`, `defineIcon()`, `registerIcons()`                     | Icon registry and custom path helpers                            |
| `./utils/form-rules`      | `required()`, `minLength()`, `pattern()`                               | Declarative rule builders for [LuForm](./lu-form.html)           |
| `./utils/standard-schema` | `fromStandardSchema()`                                                 | Bridge Zod, Valibot, or ArkType into `LuForm`                    |
| `./utils/prose`           | `bindProseEnhancements()`                                              | Opt-in copy buttons and lightbox for static Markdown             |

For general storage, debounce/throttle, store hydration, and DOM observer composables, visit [Hooks Composables](../hooks/index.html).
