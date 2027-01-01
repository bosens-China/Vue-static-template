---
title: Config Provider
tier: 0 B JS
summary: Zero-JS CSS variable cascade container for theme mode, primary color, border radius, and control density overrides.
---

Applies site-wide or scoped theme overrides via native CSS custom properties and `data-lu-theme`, cascading cleanly across three layers (root config, nested scope, and individual component props) without runtime `provide / inject` (0 B JS).

## Examples

:::demo config-provider-scoped
title: Scoped Theme Isolation & Per-Component Overrides
description: Renders light emerald and dark (#09090b) scopes side by side while child buttons can still override tokens or props locally.
:::

:::demo config-provider-density
title: Control Density Presets (sm / md / lg) & Radius
description: Switch control heights and font sizes across a whole subtree via size, while individual controls can opt out with their own size prop.
:::

## Props

| Name                | Type                               | Default     | Description                                                                                                  |
| :------------------ | :--------------------------------- | :---------- | :----------------------------------------------------------------------------------------------------------- |
| `theme`             | `'inherit' \| 'light' \| 'dark'`   | `'inherit'` | Inherits site theme or forces a scoped light/dark subtree                                                    |
| `size`              | `'sm' \| 'md' \| 'lg'`             | `undefined` | Scoped density preset (scales control height, font size, and `LuSpace` gap)                                  |
| `primaryColor`      | `string`                           | `''`        | Brand accent overriding `--ui-blue` (auto-derives `--ui-dark-blue`, `--ui-focus-ring`, `--ui-list-selected`) |
| `primaryHoverColor` | `string`                           | `''`        | Explicit hover brand color `--ui-dark-blue`                                                                  |
| `successColor`      | `string`                           | `''`        | Overrides success color `--ui-green`                                                                         |
| `warningColor`      | `string`                           | `''`        | Overrides warning color `--ui-orange`                                                                        |
| `dangerColor`       | `string`                           | `''`        | Overrides danger color `--ui-red`                                                                            |
| `radius`            | `number \| string`                 | `undefined` | Scoped base border radius (such as `6` or `'8px'`)                                                           |
| `componentHeight`   | `number \| string`                 | `undefined` | Overrides base control height `--ui-component-height`                                                        |
| `fontSize`          | `number \| string`                 | `undefined` | Overrides base font size `--ui-font`                                                                         |
| `space`             | `number \| string`                 | `undefined` | Overrides default `LuSpace` gap `--ui-space`                                                                 |
| `motion`            | `'normal' \| 'fast' \| 'none'`     | `undefined` | Global transition duration (`0.2s` / `0.1s` / `0s`)                                                          |
| `scrollbarSize`     | `number \| string`                 | `undefined` | Overrides descendant `LuScrollbar` thumb width `--ui-scrollbar-size`                                         |
| `zIndex`            | `number`                           | `undefined` | Overrides base overlay stacking `--ui-z-index`                                                               |
| `tokens`            | `Record<string, string \| number>` | `undefined` | Passes arbitrary `--ui-*` or `--lu-*` custom properties                                                      |
| `surface`           | `boolean`                          | `false`     | Applies `--ui-page-bg` canvas background and `--ui-dark` text color to the wrapper                           |
| `tag`               | `'div' \| 'section'`               | `'div'`     | Semantic wrapper HTML element                                                                                |

## Slots

| Slot       | Description                                  |
| :--------- | :------------------------------------------- |
| `#default` | Subtree affected by the scoped configuration |
