---
title: Form & Validation
tier: Interactive
summary: Unified form system pairing async-validator and Standard Schema validation with 0 B JS LuFormItem layout wrappers.
---

The canonical form pattern pairs **`<LuForm>` + `<LuFormItem>` + atomic controls (`LuInput` / `LuSelect` / `LuTextarea` / `LuCheckbox` / `LuRadio`)**. `LuForm` handles declarative `:rules` via `async-validator`, optional `:schema` (Zod v4 / Valibot / ArkType), and HTML5 constraint fallbacks. `LuFormItem` (exported independently at `@vue-static-template/lulu/LuFormItem.vue`, strictly **0 B JS**) manages labels, required marks, hints, and inline error placement.

## Examples

:::demo full-validation
title: AntD-Style :rules Validation (Async Uniqueness & Cross-Field Matching)
description: Demonstrates async-validator rules with blur uniqueness check, email validation, password confirmation, checkbox minChecked, and radio agreement.
:::

:::demo form-layout-size
title: Cascading Size, Layout & Disabled State (size / layout / labelWidth / disabled)
description: Cascades size, vertical/horizontal layout, and native fieldset disabled state to all child controls and default form actions.
:::

## Standard Schema (Zod / Valibot / ArkType)

Alongside `:rules`, `LuForm` implements the zero-dependency `LuStandardSchema` (Standard Schema v1) contract. When both `:rules` and `:schema` are provided, rules run first and schema validation follows with built-in stale-async race protection:

```vue
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import * as v from 'valibot'
import LuForm from '@vue-static-template/lulu/LuForm.vue'
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'

// Declare schemas or rules containing functions/regexes with ref() so they pass cleanly at runtime
const loginSchema = ref(
  v.object({
    email: v.pipe(v.string(), v.nonEmpty('Email is required'), v.email('Invalid email format')),
    port: v.pipe(v.string(), v.transform(Number), v.minValue(1024, 'Port must be >= 1024')),
  }),
)

function onSubmit(values: Record<string, unknown>) {
  console.log('Validated:', values)
}
</script>

<template>
  <LuForm :schema="loginSchema" @valid-submit="onSubmit">
    <LuFormItem name="email" label="Email" :required="true">
      <LuInput name="email" type="email" />
    </LuFormItem>
    <LuFormItem name="port" label="Port">
      <LuInput name="port" type="number" value="3000" />
    </LuFormItem>
  </LuForm>
</template>
```

> Raw collected values are strings (`boolean` for single checkboxes, `string[]` for checkbox groups); transform numeric fields explicitly in your schema with `transform(Number)`. Rootless schema issues attach to `errors._form`.

## LuFormRule Reference

Import types with `import type { LuFormRules, LuFormRule, LuStandardSchema } from '@vue-static-template/lulu/types'`. Each field accepts a single rule or an array:

- **Core checks**: `required`, `message`, `whitespace`, `enum`, `pattern`, `transform`
- **Types & bounds**: `type` (`'string' | 'number' | 'integer' | 'float' | 'boolean' | 'array' | 'regexp' | 'email' | 'url' | 'hex' | 'enum' | 'pattern' | 'any'`), `min`, `max`, `len`
- **Sugar helpers**: `matchField` / `matchMessage` (cross-field matching such as password confirmation), `minChecked` / `maxChecked` (checkbox group counts)
- **Trigger timing**: `trigger?: 'blur' | 'input' | 'submit'` (submit validates all rules; defaults to `validateOn`)
- **Custom validator**: `validator: (value, allValues, rule) => string | boolean | void | Error | Promise<...>`
- **Native fallback**: Fields omitted from `:rules` still honor `required`, `type="email|url|number"`, `minlength`, `maxlength`, `min`, `max`, `pattern`, and `LuFormItem`'s `data-lu-required`

## LuForm Props

| Name          | Type                            | Default      | Description                                                                                       |
| :------------ | :------------------------------ | :----------- | :------------------------------------------------------------------------------------------------ |
| `validateOn`  | `'blur' \| 'input' \| 'submit'` | `'blur'`     | Default validation trigger                                                                        |
| `rules`       | `LuFormRules`                   | `undefined`  | AntD-style field rule map powered by `async-validator`                                            |
| `schema`      | `LuStandardSchema`              | `undefined`  | Optional Standard Schema object (Zod v4 / `zod/mini` / Valibot / ArkType)                         |
| `size`        | `'sm' \| 'md' \| 'lg'`          | `undefined`  | Cascades control and action button scale via CSS variables (inherits `LuConfigProvider` if unset) |
| `layout`      | `'vertical' \| 'horizontal'`    | `'vertical'` | Cascades layout to child `LuFormItem` (falls back to vertical at `<= 640px`)                      |
| `labelWidth`  | `string`                        | `''`         | Sets `--lu-form-item-label-width` for horizontal forms                                            |
| `disabled`    | `boolean`                       | `false`      | Disables all child controls and default action buttons via `<fieldset disabled>`                  |
| `submitText`  | `string`                        | `'Submit'`   | Default submit button label                                                                       |
| `resetText`   | `string`                        | `'Reset'`    | Default reset button label                                                                        |
| `showReset`   | `boolean`                       | `true`       | Whether to show the reset button in the default footer                                            |
| `showActions` | `boolean`                       | `true`       | Whether to render the default footer action bar                                                   |
| `showSummary` | `boolean`                       | `true`       | Whether to show the top ErrorTip summary on failed validation                                     |

## LuForm Events

| Event            | Payload                                                     | Description                                                     |
| :--------------- | :---------------------------------------------------------- | :-------------------------------------------------------------- |
| `@validSubmit`   | `(values: Record<string, FormFieldValue>) => void`          | Emitted when all fields pass validation on submit               |
| `@invalidSubmit` | `(message: string, errors: Record<string, string>) => void` | Emitted when validation fails, with summary and field error map |
| `@reset`         | `() => void`                                                | Emitted after form reset and validation state clear             |

## LuForm Slots

| Slot       | Description                                                             |
| :--------- | :---------------------------------------------------------------------- |
| `#default` | Form fields and grouped sections                                        |
| `#actions` | Custom footer actions (defaults to `LuButton` submit and reset buttons) |

## LuFormItem Props

> Independent subpath export: `@vue-static-template/lulu/LuFormItem.vue` (strictly **0 B JS**, no `async-validator`).

| Name         | Type                         | Default      | Description                                                                                    |
| :----------- | :--------------------------- | :----------- | :--------------------------------------------------------------------------------------------- |
| `name`       | `string`                     | `''`         | Field name (`data-lu-field`) used by `LuForm` to mount inline errors                           |
| `label`      | `string`                     | `''`         | Field label text (sets `data-lu-label` for error messages)                                     |
| `forId`      | `string`                     | `''`         | Target control `id` for label-click focusing                                                   |
| `required`   | `boolean`                    | `false`      | Displays required asterisk and sets `data-lu-required`                                         |
| `hint`       | `string`                     | `''`         | Helper text below the control                                                                  |
| `error`      | `string`                     | `''`         | Static error text (takes precedence over `hint` and highlights border)                         |
| `layout`     | `'vertical' \| 'horizontal'` | `'vertical'` | Label and control arrangement                                                                  |
| `labelWidth` | `string`                     | `''`         | Label column width in horizontal mode (inherits `--lu-form-item-label-width`, default `112px`) |

## LuFormItem Slots

| Slot       | Description                                                |
| :--------- | :--------------------------------------------------------- |
| `#default` | Form control slot                                          |
| `#label`   | Custom field label content                                 |
| `#extra`   | Helper action or counter aligned to the right of the label |

## CSS Tokens

| Token                        | Default | Description                                                               |
| :--------------------------- | :------ | :------------------------------------------------------------------------ |
| `--lu-form-gap`              | `16px`  | Vertical spacing between form items (`12px / 16px / 20px` for `sm/md/lg`) |
| `--lu-form-item-label-width` | `112px` | Cascaded label width for `layout="horizontal"`                            |
