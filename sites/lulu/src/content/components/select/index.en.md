---
title: Select
tier: Interactive
usageCode: '<LuSelect v-model="env" name="env" aria-label="Deployment environment" :options="options" />'
summary: 'Enhanced native <select> control preserving mobile system pickers and full keyboard accessibility.'
---

Styled native `<select>` control for larger single-choice option lists, preserving native mobile system pickers and full keyboard navigation. As an atomic input control, wrap it with `<LuFormItem label="...">` and `<LuForm :rules="rules">` when labels, hints, or validation are needed.

## Code Demos

:::demo select-basic
title: Three Sizes, Placeholder, and Disabled Options
description: Supports sm, md, and lg sizes with declarative options arrays, empty placeholder text, and per-option disabled state.
:::

## Props

| Name          | Type                        | Default     | Description                                                                                   |
| :------------ | :-------------------------- | :---------- | :-------------------------------------------------------------------------------------------- |
| `id`          | `string`                    | `''`        | Custom native `id` (auto-generated when empty)                                                |
| `name`        | `string`                    | `''`        | Native form field name                                                                        |
| `size`        | `'sm' \| 'md' \| 'lg'`      | `'md'`      | Select height and font-size preset                                                            |
| `options`     | `readonly LuSelectOption[]` | `[]`        | Option items (`value`, `label`, `disabled?`)                                                  |
| `modelValue`  | `string`                    | `undefined` | Controlled selected value (supports `v-model` two-way sync)                                   |
| `value`       | `string`                    | `''`        | Uncontrolled default selected value                                                           |
| `placeholder` | `string`                    | `''`        | Placeholder text shown when value is empty                                                    |
| `disabled`    | `boolean`                   | `false`     | Disable select interaction                                                                    |
| `required`    | `boolean`                   | `false`     | Required constraint                                                                           |
| `invalid`     | `boolean`                   | `false`     | Error state: danger border and `aria-invalid` (error copy rendered by `LuFormItem`/`LuForm`)  |
| `block`       | `boolean`                   | `false`     | Force full parent width (compact in horizontal flex toolbars; full-width in vertical columns) |
| `width`       | `string`                    | `''`        | Explicit outer container width (e.g. `'220px'`)                                               |
| `ariaLabel`   | `string`                    | `''`        | Accessible name when no external `<label>` is present                                         |

## Events

| Event                | Payload                   | Description                                              |
| :------------------- | :------------------------ | :------------------------------------------------------- |
| `@update:modelValue` | `(value: string) => void` | Emitted synchronously when selection changes (`v-model`) |
| `@change`            | `(value: string) => void` | Emitted when the selected option changes                 |

## CSS Tokens

| Token                | Default                            | Description                                         |
| :------------------- | :--------------------------------- | :-------------------------------------------------- |
| `--lu-select-height` | `var(--ui-component-height, 40px)` | Select box height (`sm` / `lg` adjust by `-/+ 6px`) |
| `--lu-select-radius` | `var(--ui-radius, 6px)`            | Select box border radius                            |
