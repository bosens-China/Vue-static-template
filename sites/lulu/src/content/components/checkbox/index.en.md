---
title: Checkbox
tier: 0 B JS (default)
summary: Pure CSS styled checkbox supporting indeterminate state (tiny client handler when indeterminate is true), disabled state, and LuForm validation.
---

Supports both single checkboxes and `options`-driven checkbox groups with zero runtime JS by default. Passing `indeterminate` compiles a tiny script to clear the mixed state (`aria-checked="mixed"`) on click. Single items accept `required`, and groups wrapped in `[data-lu-min-checked]` integrate directly with `LuForm`.

## Examples

:::demo checkbox-states
title: Default, Indeterminate, Three Sizes & Groups
description: Pure CSS native checkbox styling with sm / md / lg sizes, keyboard Space toggling, and accessible focus rings.
:::

## Props

| Name            | Type                          | Default        | Description                                              |
| :-------------- | :---------------------------- | :------------- | :------------------------------------------------------- |
| `id`            | `string`                      | `''`           | Custom native `id` (auto-generated when empty)           |
| `label`         | `string`                      | `''`           | Label text in single-checkbox mode                       |
| `name`          | `string`                      | `''`           | Native form field name                                   |
| `value`         | `string`                      | `'on'`         | Submitted value in single-checkbox mode                  |
| `size`          | `'sm' \| 'md' \| 'lg'`        | `'md'`         | Checkbox box and label size                              |
| `checked`       | `boolean`                     | `false`        | Initial checked state in single mode                     |
| `indeterminate` | `boolean`                     | `false`        | Indeterminate visual state (sets `aria-checked="mixed"`) |
| `options`       | `readonly LuCheckboxOption[]` | `undefined`    | Renders a checkbox group when provided                   |
| `defaultValues` | `readonly string[]`           | `[]`           | Default checked values in `options` group mode           |
| `direction`     | `'horizontal' \| 'vertical'`  | `'horizontal'` | Layout direction in `options` group mode                 |
| `disabled`      | `boolean`                     | `false`        | Disables interaction                                     |
| `required`      | `boolean`                     | `false`        | Marks the field as required                              |

## Slots

| Slot       | Description                                                           |
| :--------- | :-------------------------------------------------------------------- |
| `#default` | Custom rich label content in single-checkbox mode (may include links) |

## CSS Tokens

| Token                  | Default                 | Description                                      |
| :--------------------- | :---------------------- | :----------------------------------------------- |
| `--lu-checkbox-size`   | `18px`                  | Box width and height (`sm` `15px` / `lg` `21px`) |
| `--lu-checkbox-radius` | `var(--ui-radius, 6px)` | Checkbox border radius                           |
