---
title: Icon
tier: 0 B JS
summary: 58 curated SVG icons statically inlined on demand with defineIcon, custom paths, default slot, and TypeScript hints.
---

Built-in stroke SVG icon set that statically inlines `<svg><path>` markup at build time for referenced icons only, keeping unused icons out of HTML and JS (0 B JS). Supports `defineIcon()`, `paths`, and default SVG slot customization.

## Examples

:::demo gallery
title: Built-in Icon Gallery
description: Covers navigation, theme toggles, code actions, status feedback, and form controls, inheriting text color via currentColor.
:::

:::demo sizes-tones
title: Size Presets, Pixel Values & Semantic Tones
description: Supports sm / md / lg presets or numeric pixels, with configurable stroke-width.
:::

:::demo icon-custom
title: Custom Icons (defineIcon / paths / Default Slot)
description: Define scoped icon objects on demand, pass raw SVG path strings, or embed arbitrary multi-element SVGs via the default slot.
:::

## Props

| Name          | Type                             | Default       | Description                                                                                                        |
| :------------ | :------------------------------- | :------------ | :----------------------------------------------------------------------------------------------------------------- |
| `name`        | `LuIconName`                     | `'info'`      | Built-in icon name or custom key registered in `LuCustomIconRegistry`                                              |
| `icon`        | `LuIconDefinition`               | `undefined`   | Custom icon object created via `defineIcon(paths, viewBox?, filled?)` (highest priority)                           |
| `paths`       | `string \| readonly string[]`    | `undefined`   | Raw SVG `<path d="...">` string or array                                                                           |
| `viewBox`     | `string`                         | `'0 0 24 24'` | Custom SVG `viewBox` coordinate box                                                                                |
| `size`        | `number \| 'sm' \| 'md' \| 'lg'` | `18`          | Icon width and height (`sm` = `15`, `md` = `18`, `lg` = `22`)                                                      |
| `strokeWidth` | `number`                         | `1.8`         | SVG stroke width (omitted automatically for filled icons)                                                          |
| `fill`        | `string`                         | `undefined`   | SVG fill color (defaults to `'none'` for stroke icons and `'currentColor'` for `filled: true` icons like `github`) |
| `label`       | `string`                         | `''`          | Sets `aria-label` when meaningful; defaults to `aria-hidden="true"` when empty                                     |

## Slots

| Slot       | Description                                                                                     |
| :--------- | :---------------------------------------------------------------------------------------------- |
| `#default` | Custom inner SVG elements (`<path>`, `<circle>`, `<rect>`); overrides `name` / `icon` / `paths` |

## Runtime Icon Switching

`name` statically inlines SVGs at build time. When switching icons at runtime, place multiple static `<LuIcon>` elements side by side with `v-show` (inside `#icon` on `LuButton`), or pass a reactive `:icon` value; see [Button · Runtime Icon Switching](./lu-button.html).

## Solid Brand Marks & TypeScript Augmentation

Built-in solid marks such as `github` set `filled: true` in metadata so `<LuIcon name="github" :size="18" />` renders with `fill="currentColor"` and no stroke. Custom solid marks can pass `defineIcon(paths, '0 0 24 24', true)` or `{ filled: true }`.

Augment `LuCustomIconRegistry` for full TypeScript autocomplete and type checking on custom icon names:

```ts
// env.d.ts — enables autocomplete for <LuIcon name="brand-rocket" />
declare module '@vue-static-template/lulu/utils/icons' {
  interface LuCustomIconRegistry {
    'brand-rocket': true
  }
}
```
