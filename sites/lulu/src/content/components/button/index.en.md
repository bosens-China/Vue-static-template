---
title: Button
tier: 0 B JS
summary: Modern LuLu Edge button supporting 7 semantic variants, built-in icons, icon-only mode, loading state, and link switching.
---

Triggers page actions or link navigation. Use `variant="primary"` for primary actions, combine `icon-only` with `ghost` or `text` for toolbars, and pass `href` to render a native `<a>` element automatically (0 B JS).

## Examples

:::demo button-variants
title: Semantic Variants & Base Styles
description: Covers default, primary, success, warning, danger, ghost, and text visual tiers.
:::

:::demo icons-sizes
title: Icon Buttons, Circle Mode & Three Sizes
description: Inline static SVGs directly via the icon prop, with icon-only toolbar support and sm / md / lg sizes.
:::

:::demo states-links
title: Loading, Disabled & Native Link Mode
description: Loading uses a pure CSS spinner (0 B JS); passing href renders a native <a> element automatically.
:::

> **Switching icons at runtime** (such as theme toggles, copy confirmation, or play/pause): prefer placing multiple static `<LuIcon>` elements inside the `#icon` slot and toggling them with `v-show`. This keeps DOM updates fine-grained without emitting a `LuButton` client script or pulling the full `utils/icons.js` table into your bundle. `vite-plugin-vue-static >= 0.20.0` also supports passing a reactive `computed` directly to `:icon` (such as `:icon="iconName"`) when dynamic icon names are needed.

```vue
<LuButton icon-only aria-label="Toggle theme" @click="toggleDark">
  <template #icon>
    <LuIcon v-show="!isDark" name="sun" />
    <LuIcon v-show="isDark" name="moon" />
  </template>
</LuButton>
```

## Props

| Name         | Type                                                                                | Default     | Description                                                                                        |
| :----------- | :---------------------------------------------------------------------------------- | :---------- | :------------------------------------------------------------------------------------------------- |
| `variant`    | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger' \| 'ghost' \| 'text'` | `'default'` | Semantic visual style                                                                              |
| `size`       | `'sm' \| 'md' \| 'lg'`                                                              | `'md'`      | Height and icon size, tracking `--ui-component-height` and `--ui-font`                             |
| `icon`       | `LuIconName`                                                                        | `undefined` | Built-in SVG icon name (static values keep 0 B JS; see `#icon` + `v-show` above for dynamic icons) |
| `iconOnly`   | `boolean`                                                                           | `false`     | Square or circular icon-only mode (pair with `ariaLabel`)                                          |
| `circle`     | `boolean`                                                                           | `false`     | Pill or full-circle border radius                                                                  |
| `href`       | `string`                                                                            | `''`        | Renders as a native `<a>` link when provided                                                       |
| `target`     | `string`                                                                            | `''`        | Link `target` attribute (such as `'_blank'`)                                                       |
| `nativeType` | `'button' \| 'submit' \| 'reset'`                                                   | `'button'`  | Native `<button>` `type` attribute                                                                 |
| `loading`    | `boolean`                                                                           | `false`     | Shows a pure CSS spinner and prevents duplicate clicks                                             |
| `disabled`   | `boolean`                                                                           | `false`     | Disables interaction                                                                               |
| `block`      | `boolean`                                                                           | `false`     | Expands button to full container width                                                             |
| `ariaLabel`  | `string`                                                                            | `''`        | Accessible label, recommended for `iconOnly` buttons                                               |

## Events

| Event    | Payload                       | Description                                      |
| :------- | :---------------------------- | :----------------------------------------------- |
| `@click` | `(event: MouseEvent) => void` | Native click event forwarded to the root element |

## Slots

| Slot       | Description                                                |
| :--------- | :--------------------------------------------------------- |
| `#default` | Button label content                                       |
| `#icon`    | Custom leading icon (see the runtime toggle example above) |

## CSS Tokens

| Token                   | Default                                  | Description                                                |
| :---------------------- | :--------------------------------------- | :--------------------------------------------------------- |
| `--lu-button-height`    | `var(--ui-component-height, 40px)`       | Button height (`sm` / `lg` offset by `-8px` / `+6px`)      |
| `--lu-button-radius`    | `var(--ui-radius, 6px)`                  | Button border radius                                       |
| `--lu-button-padding-x` | `16px`                                   | Horizontal padding (`sm`: `12px`, `lg`: `22px`)            |
| `--lu-button-font-size` | `var(--ui-font, 14px)`                   | Button label font size                                     |
| `--lu-button-icon-size` | `calc(var(--lu-button-font-size) * 1.2)` | Built-in icon size, scaling with `<LuConfigProvider size>` |
