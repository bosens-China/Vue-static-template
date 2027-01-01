---
title: Segmented
tier: Interactive
summary: 'Radio-backed segmented switcher with arrow-key support, icons, disabled options, and full-width mode.'
---

Ideal for switching mutually exclusive view modes (grid / list) or reporting intervals (day / week / month). Backed by native `<input type="radio">` and `role="radiogroup"` with arrow-key navigation and per-option disabling.

## Code Demos

:::demo segmented-basic
title: v-model Binding, Icon Options, and Full-Width Layout
description: Supports two-way v-model sync, per-option disabled state, sm/md/lg sizes, and equal-width block mode.
:::

## Props

| Name           | Type                           | Default               | Description                                                        |
| :------------- | :----------------------------- | :-------------------- | :----------------------------------------------------------------- |
| `options`      | `readonly LuSegmentedOption[]` | `[]`                  | Segmented option items (`value`, `label`, `icon?`, `disabled?`)    |
| `modelValue`   | `string`                       | `undefined`           | Controlled selected value (supports `v-model` two-way sync)        |
| `defaultValue` | `string`                       | `''`                  | Uncontrolled initial value (defaults to the first item when empty) |
| `size`         | `'sm' \| 'md' \| 'lg'`         | `'md'`                | Control height and padding preset                                  |
| `block`        | `boolean`                      | `false`               | Stretch to parent width with equal segment widths                  |
| `disabled`     | `boolean`                      | `false`               | Disable all segments                                               |
| `name`         | `string`                       | `''`                  | Native `radio` group name (auto-generated unique ID by default)    |
| `ariaLabel`    | `string`                       | `'Segmented options'` | Accessible group label                                             |

## Events

| Event                | Payload                   | Description                                              |
| :------------------- | :------------------------ | :------------------------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | Emitted synchronously when selection changes (`v-model`) |
| `@change`            | `(value: string) => void` | Emitted when the active segment changes                  |

## CSS Tokens

| Token                   | Default                 | Description                                                    |
| :---------------------- | :---------------------- | :------------------------------------------------------------- |
| `--lu-segmented-radius` | `var(--ui-radius, 6px)` | Segment radius (outer track adds `2px` for concentric corners) |
