---
title: Quick Start
group: Guides
summary: Install @vue-static-template/lulu, load tokens.css, and import 54 zero-VDOM Vue 3 SFC components on demand by subpath.
---

## Introduction

**LuLu Static** (`@vue-static-template/lulu`) is the official zero-VDOM component library for `vite-plugin-vue-static`. Rebuilt on LuLu UI (Edge) visual and interaction semantics, it ships **54 exported components** across 8 categories (Basic, Layout, Navigation, Form, Content & Docs, Data & Marketing, Overlay, and Feedback).

- **Zero VDOM runtime**: No `vue` runtime package required. Static components compile to **0 B JS**, and interactive components compile to fine-grained native DOM bindings.
- **Exact subpath imports**: Import individual `.vue` SFCs through `package.json#exports`. Unused components, icons, and styles never enter your build output.
- **Native CSS design tokens**: Zero Tailwind, UnoCSS, or CSS preprocessor dependency. Light and dark modes and local token overrides work out of the box.

> If you have not set up `vite-plugin-vue-static` yet, see [Quick Start](../framework/docs/quick-start.html) and [SFC Syntax Constraints](../framework/docs/syntax.html) first.

## Installation

Install the library in a project configured with `vite-plugin-vue-static` (`>= 0.23.0`):

```bash
pnpm add @vue-static-template/lulu
```

The package declares `vite-plugin-vue-static` as a peer dependency and bundles only `async-validator` for form validation. No extra `vue` or CSS plugin is needed.

## Load Tokens & Import Components

Import `tokens.css` once in your root layout (for example `src/pages/layout.vue`), then import only the components each page needs by subpath:

```vue
<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
</script>

<template>
  <LuSpace size="md" align="center">
    <LuButton variant="primary" icon="zap">Start Build</LuButton>
    <LuPopover title="Deploy now?" :confirm="true" confirm-variant="primary">
      <template #trigger>
        <LuButton variant="default">Confirm Popover</LuButton>
      </template>
    </LuPopover>
  </LuSpace>
</template>
```

> Under Vite's default `build.cssCodeSplit: true`, importing `@vue-static-template/lulu/tokens.css` in your root layout extracts it cleanly into the shared `assets/css/common-[hash].css` with 0 B JS.

## Automatic Zero-VDOM Tiering

You do not need server/client directives. The compiler automatically classifies each component based on whether it uses client-side reactive state:

| Compilation Tier         | Representative Components                                                                                                                                                                                                                                                                                                  | Output Profile                                                                                                                                                                                               |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static (0 B JS)          | `LuButton`, `LuIcon`, `LuTag`, `LuKbd`, `LuAvatar`, `LuBadge`, `LuDivider`, `LuCard`, `LuSpace`, `LuContainer`, `LuGrid`, `LuLayout`, `LuScrollbar`, `LuConfigProvider`, `LuMenu`, `LuPager`, `LuCollapse`, `LuRadio`, `LuCheckbox` (default), `LuProse`, `LuSteps`, `LuCompare`, `LuTimeline`, `LuStatistic`, `LuMarquee` | Semantic HTML and scoped CSS only with no `<script>`. Accordions, radios, and checkboxes lean on native `<details name>` and `<input>` (`LuCheckbox` emits a tiny script only when `:indeterminate="true"`). |
| Fine-grained interactive | `LuPagination`, `LuTab`, `LuDialog`, `LuDrawer`, `LuPopover`, `LuSegmented`, `LuDrop`, `LuSwitch`, `LuInput`, `LuSelect`, `LuTable`, `LuForm`, `LuCommand`, `LuToc`, `LuBackTop`                                                                                                                                           | Compiled to direct DOM bindings. Dialogs, drawers, and popovers use native `<dialog>` and Popover API Top Layer, sharing the lightweight signal core on demand.                                              |

## On-Demand Icons & Public Types

- **On-demand icons**: `LuIcon` statically inlines only referenced built-in SVG paths at build time; see [Icons & Custom SVG](./icons.html) for `defineIcon()` and global registration.
- **Zero-runtime types entry**: Import component options, form rules, and theme types from `@vue-static-template/lulu/types`:

```ts
import type {
  FieldValidationRule,
  LuConfigOptions,
  LuMenuGroup,
  LuPagerLink,
  LuSelectOption,
  LuTableColumn,
  LuThemeMode,
} from '@vue-static-template/lulu/types'
```

## Next Steps

- [Theming & Typography](./theming.html): Learn the three-layer CSS token system, dark mode, `buildThemeInitScript()`, `LuConfigProvider`, and `prose.css`.
- [Component Catalog](./components.html): Browse interactive demos and API docs across all 8 component categories.
- [Icons & Custom SVG](./icons.html): Tree-shaken built-in icons, `defineIcon()`, and `registerIcons()`.
- [Composables & Utilities](./composables.html): Explore `useTheme`, `useColorMode`, `useClipboard`, `useLightTip`, and zero-reactivity DOM utils.
- [Building Zero-VDOM Component Libraries](../framework/docs/components.html): Read how to author custom components with the same compile-time model.
