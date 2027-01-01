---
title: Tabs
tier: Interactive
usageCode: '<LuTab v-model="activeTab" :items="[{ key: ''a'', label: ''Overview'' }, { key: ''b'', label: ''Config'' }]" variant="line"><template #a>Overview content</template><template #b>Config content</template></LuTab>'
summary: 'Items-driven tabs with dynamic slots, v-model binding, line/card/pill variants, and keyboard navigation.'
---

Declare any number of tabs and disabled states through the `items` array, render panels via `#<item.key>` named slots (also backwards-compatible with `#panel1`..`#panelN`), and bind the active tab via Vue 3 `v-model`, with automatic `aria-controls` / `aria-labelledby` wiring and arrow-key focus management.

## Code Demos

:::demo line-disabled
title: Line Variant, Dynamic Slots, and v-model Binding
description: Supports arbitrary item.key panel slots, parent-child v-model sync, and arrow-key navigation that skips disabled tabs.
:::

:::demo card-pill
title: Pill Variant
description: Suited for dashboard panels and compact toolbar view switchers.
:::

## Props

| Name            | Type                         | Default           | Description                                                                                                    |
| :-------------- | :--------------------------- | :---------------- | :------------------------------------------------------------------------------------------------------------- |
| `items`         | `readonly LuTabItem[]`       | Two default items | Tab configuration items (defaults to `[{ key: 'tab1', label: 'Overview' }, { key: 'tab2', label: 'Config' }]`) |
| `modelValue`    | `string`                     | `''`              | Controlled active tab `key` (supports `v-model`)                                                               |
| `defaultActive` | `string`                     | `''`              | Uncontrolled default active tab `key` (defaults to first item when empty)                                      |
| `variant`       | `'line' \| 'card' \| 'pill'` | `'line'`          | Visual style (`line`, `card`, or `pill`)                                                                       |

## Events

| Event                | Payload                 | Description                                         |
| :------------------- | :---------------------- | :-------------------------------------------------- |
| `@update:modelValue` | `(key: string) => void` | Emitted synchronously on tab switch (for `v-model`) |
| `@change`            | `(key: string) => void` | Emitted when the active tab changes                 |

## Slots

| Slot          | Description                                                                      |
| :------------ | :------------------------------------------------------------------------------- |
| `#<item.key>` | Panel content for the matching `item.key` tab (supports any number, recommended) |
| `#panel<N>`   | Legacy 1-based positional panel slots (e.g. `#panel1`, `#panel2`)                |
