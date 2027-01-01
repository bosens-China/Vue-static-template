---
title: Radio
tier: 0 B JS
summary: 'Pure CSS animated radio button preserving native name exclusivity and arrow-key navigation.'
---

Suited for 2 to 5 mutually exclusive inline options (use `LuSelect` for more than 5 items). Supports both single-item and `options` group modes, relying on native `<input type="radio">` for zero-JS arrow-key navigation.

## Code Demos

:::demo group
title: Exclusive Radio Group, Disabled Option, and Three Sizes
description: Sharing a name attribute forms a native radio group with sm, md, and lg sizes and full keyboard navigation at 0 B JS.
:::

## Props

| Name           | Type                         | Default        | Description                                                             |
| :------------- | :--------------------------- | :------------- | :---------------------------------------------------------------------- |
| `id`           | `string`                     | `''`           | Custom native `id` (auto-generated when empty)                          |
| `label`        | `string`                     | `''`           | Option label in single-radio mode                                       |
| `name`         | `string`                     | `''`           | Native radio group name (auto-generated in `options` mode when omitted) |
| `value`        | `string`                     | `''`           | Submitted value in single-radio mode                                    |
| `size`         | `'sm' \| 'md' \| 'lg'`       | `'md'`         | Radio dot and label size                                                |
| `checked`      | `boolean`                    | `false`        | Initial checked state in single-radio mode                              |
| `options`      | `readonly LuRadioOption[]`   | `undefined`    | Renders a full radio group when provided                                |
| `defaultValue` | `string`                     | `''`           | Default selected value in `options` group mode                          |
| `direction`    | `'horizontal' \| 'vertical'` | `'horizontal'` | Layout direction in `options` group mode                                |
| `disabled`     | `boolean`                    | `false`        | Disabled state                                                          |
| `required`     | `boolean`                    | `false`        | Required constraint                                                     |

## Slots

| Slot       | Description                              |
| :--------- | :--------------------------------------- |
| `#default` | Custom label content in single-item mode |

## CSS Tokens

| Token             | Default | Description                                       |
| :---------------- | :------ | :------------------------------------------------ |
| `--lu-radio-size` | `18px`  | Radio circle diameter (`sm` `15px` / `lg` `21px`) |
