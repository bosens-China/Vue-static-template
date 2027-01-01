---
title: Input & Textarea
tier: Interactive
summary: Single-line input and multiline textarea with v-model, clear button, three sizes, character limit, and invalid state.
---

Both `LuInput` and `LuTextarea` (exported independently at `@vue-static-template/lulu/LuInput.vue` and `@vue-static-template/lulu/LuTextarea.vue`) are **pure atomic form controls** handling input interaction, clearing, sizing, and `invalid` styling. Wrap them with `<LuFormItem label="…" hint="…">` and `<LuForm :rules="rules">` for labels and validation (see [Form & Validation](./lu-form.html)).

## Examples

:::demo basic-icons
title: Prefix Icons & Affix Slots (LuInput)
description: Use prefix-icon / suffix-icon or #prefix / #suffix slots for search inputs, domains, and unit suffixes.
:::

:::demo sizes-states
title: Three Sizes, Error & Disabled States (LuInput)
description: Supports sm / md / lg sizes; invalid highlights the border and sets aria-invalid while LuFormItem renders error text.
:::

:::demo textarea-basic
title: Multiline Input & Character Limit (LuTextarea)
description: Displays maxlength limits automatically and supports vertical resize.
:::

:::demo textarea-states
title: Three Sizes, Error & Disabled States (LuTextarea)
description: Supports sm / md / lg sizes; invalid highlights the border and sets aria-invalid while LuFormItem renders error text.
:::

## LuInput Props

| Name           | Type                                                                                  | Default     | Description                                                                    |
| :------------- | :------------------------------------------------------------------------------------ | :---------- | :----------------------------------------------------------------------------- |
| `id`           | `string`                                                                              | `''`        | Custom native `id` (auto-generated when empty)                                 |
| `name`         | `string`                                                                              | `''`        | Native form field name                                                         |
| `type`         | `'text' \| 'email' \| 'password' \| 'search' \| 'url' \| 'number' \| 'tel'`           | `'text'`    | Native `<input>` type                                                          |
| `size`         | `'sm' \| 'md' \| 'lg'`                                                                | `'md'`      | Input height preset                                                            |
| `placeholder`  | `string`                                                                              | `''`        | Placeholder text                                                               |
| `modelValue`   | `string`                                                                              | `undefined` | Controlled input value (`v-model` two-way binding)                             |
| `value`        | `string`                                                                              | `''`        | Uncontrolled initial value (preserves native `form.reset()`)                   |
| `clearable`    | `boolean`                                                                             | `false`     | Shows clear button when non-empty and refocuses on clear                       |
| `disabled`     | `boolean`                                                                             | `false`     | Disables input                                                                 |
| `readonly`     | `boolean`                                                                             | `false`     | Marks input as read-only                                                       |
| `required`     | `boolean`                                                                             | `false`     | Marks input as required                                                        |
| `invalid`      | `boolean`                                                                             | `false`     | Error state: red border and `aria-invalid` (pair with `LuFormItem` / `LuForm`) |
| `minlength`    | `number`                                                                              | `undefined` | Native minimum character length                                                |
| `maxlength`    | `number`                                                                              | `undefined` | Native maximum character length                                                |
| `min`          | `number`                                                                              | `undefined` | Native minimum value (`type="number"`)                                         |
| `max`          | `number`                                                                              | `undefined` | Native maximum value (`type="number"`)                                         |
| `pattern`      | `string`                                                                              | `undefined` | Native regex validation pattern                                                |
| `ariaLabel`    | `string`                                                                              | `''`        | Accessible label when no external `<label>` is used                            |
| `autocomplete` | `string`                                                                              | `''`        | Browser autofill hint (`'email'`, `'current-password'`)                        |
| `inputmode`    | `'none' \| 'text' \| 'tel' \| 'url' \| 'email' \| 'numeric' \| 'decimal' \| 'search'` | `undefined` | Virtual keyboard hint on mobile                                                |
| `prefixIcon`   | `LuIconName`                                                                          | `undefined` | Built-in static SVG prefix icon                                                |
| `suffixIcon`   | `LuIconName`                                                                          | `undefined` | Built-in static SVG suffix icon                                                |
| `width`        | `string`                                                                              | `''`        | Custom outer container width                                                   |

## LuInput Events

| Event                | Payload                   | Description                                 |
| :------------------- | :------------------------ | :------------------------------------------ |
| `@update:modelValue` | `(value: string) => void` | Emitted on input or clear (`v-model`)       |
| `@input`             | `(value: string) => void` | Emitted immediately on every input or clear |
| `@change`            | `(value: string) => void` | Emitted on blur value commit or clear       |
| `@clear`             | `() => void`              | Emitted when the clear button is clicked    |

## LuInput Slots

| Slot      | Description                     |
| :-------- | :------------------------------ |
| `#prefix` | Custom leading text or element  |
| `#suffix` | Custom trailing text or element |

## LuTextarea Props

> Independent subpath export: `@vue-static-template/lulu/LuTextarea.vue`.

| Name          | Type                   | Default     | Description                                                    |
| :------------ | :--------------------- | :---------- | :------------------------------------------------------------- |
| `id`          | `string`               | `''`        | Custom native `id` (auto-generated when empty)                 |
| `name`        | `string`               | `''`        | Native form field name                                         |
| `size`        | `'sm' \| 'md' \| 'lg'` | `'md'`      | Padding and font size preset                                   |
| `placeholder` | `string`               | `''`        | Placeholder text                                               |
| `modelValue`  | `string`               | `undefined` | Controlled content (`v-model` two-way binding)                 |
| `value`       | `string`               | `''`        | Uncontrolled initial content (preserves native `form.reset()`) |
| `clearable`   | `boolean`              | `false`     | Shows a top-right clear button when non-empty                  |
| `rows`        | `number`               | `4`         | Initial visible text rows                                      |
| `maxlength`   | `number`               | `undefined` | Maximum allowed characters (displays counter hint when set)    |
| `disabled`    | `boolean`              | `false`     | Disables textarea                                              |
| `readonly`    | `boolean`              | `false`     | Marks textarea as read-only                                    |
| `required`    | `boolean`              | `false`     | Marks textarea as required                                     |
| `invalid`     | `boolean`              | `false`     | Error state: red border and `aria-invalid`                     |
| `width`       | `string`               | `''`        | Custom outer container width                                   |
| `ariaLabel`   | `string`               | `''`        | Accessible label when no external `<label>` is used            |

## LuTextarea Events

| Event                | Payload                   | Description                                 |
| :------------------- | :------------------------ | :------------------------------------------ |
| `@update:modelValue` | `(value: string) => void` | Emitted on input or clear (`v-model`)       |
| `@input`             | `(value: string) => void` | Emitted immediately on every input or clear |
| `@change`            | `(value: string) => void` | Emitted on blur value commit or clear       |
| `@clear`             | `() => void`              | Emitted when the clear button is clicked    |

## CSS Tokens

| Token                   | Default                            | Description                                           |
| :---------------------- | :--------------------------------- | :---------------------------------------------------- |
| `--lu-input-height`     | `var(--ui-component-height, 40px)` | Input height (`sm` / `lg` offset by `±6px`)           |
| `--lu-input-radius`     | `var(--ui-radius, 6px)`            | Input border radius                                   |
| `--lu-input-padding-x`  | `11px`                             | Horizontal input padding (`sm` `9px` / `lg` `14px`)   |
| `--lu-textarea-radius`  | `var(--ui-radius, 6px)`            | Textarea border radius                                |
| `--lu-textarea-padding` | `10px 12px`                        | Textarea padding (`sm` `7px 10px` / `lg` `12px 14px`) |
