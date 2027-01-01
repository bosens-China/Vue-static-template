---
title: Icons & Custom SVG
group: Guides
summary: Statically inline 58 built-in stroke icons with LuIcon (0 B JS) and extend with defineIcon(), registerIcons(), or default SVG slots.
---

## Compile-Time On-Demand Inlining

`LuIcon` and `@vue-static-template/lulu/utils/icons` evaluate statically at build time: only icons referenced in your templates are inlined as native `<svg><path /></svg>` markup, leaving unused icons out of HTML and JS (**strictly 0 B JS**).

```vue
<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuIcon name="zap" :size="18" />
  <LuButton variant="primary" icon="check">Save Settings</LuButton>
</template>
```

See [LuIcon](./lu-icon.html) for the complete icon gallery, sizing scale, and semantic tones.

## Scoped Custom Icons: defineIcon()

Define project-specific `LuIconDefinition` objects with `defineIcon(paths, viewBox?, filled?)` and pass them to `LuIcon`'s `:icon` prop. Pass `true` as the 3rd argument for solid brand marks (like the built-in `github` icon) to render with `fill="currentColor"` and no stroke:

```ts
import { defineIcon } from '@vue-static-template/lulu/utils/icons'

export const RocketIcon = defineIcon([
  'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2',
  'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2',
])

// Solid brand mark: uses fill="currentColor" with stroke omitted
export const BrandMarkIcon = defineIcon('M12 2L2 20h20L12 2Z', '0 0 24 24', true)
```

```vue
<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { BrandMarkIcon, RocketIcon } from './icons'
</script>

<template>
  <LuIcon :icon="RocketIcon" :size="20" label="Deploy" />
  <LuIcon :icon="BrandMarkIcon" :size="20" label="Brand mark" />
</template>
```

## Global Registration & Autocomplete: registerIcons()

Register custom icon names once and augment `LuCustomIconRegistry` so `LuButton`, `LuMenu`, and `LuAlert` accept them with full TypeScript autocomplete:

```ts
import { registerIcons } from '@vue-static-template/lulu/utils/icons'

registerIcons({
  'brand-logo': ['M4 12h16M12 4v16'],
})

declare module '@vue-static-template/lulu/utils/icons' {
  interface LuCustomIconRegistry {
    'brand-logo': true
  }
}
```

## Raw SVG Slot

Pass any custom multi-color or non-`24×24` `<svg>` directly through `LuIcon`'s default slot:

```vue
<LuIcon :size="20" label="Status dot">
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="8" r="5" />
  </svg>
</LuIcon>
```
