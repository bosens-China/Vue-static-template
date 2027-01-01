---
title: Switch
tier: Interactive
usageCode: '<LuSwitch v-model="enabled" label="Enable Lightning CSS minification" :show-status="true" />'
summary: 'Instant toggle control with role="switch" semantics, smooth thumb transition, and optional state labels.'
---

Instant boolean toggle for preferences that take effect immediately (such as enabling minification or auto-refresh), built with `role="switch"` accessibility semantics. Use `LuCheckbox` instead when options are submitted as part of a form.

## Code Demos

:::demo switch-interactive
title: Three Sizes, v-model Binding, and Status Labels
description: Supports sm, md, and lg presets with two-way v-model sync; toggles cleanly via track click, label click, or parent ref updates.
:::

## Props

| Name         | Type                   | Default     | Description                                                |
| :----------- | :--------------------- | :---------- | :--------------------------------------------------------- |
| `id`         | `string`               | `''`        | Custom native `id` (auto-generated when empty)             |
| `label`      | `string`               | `''`        | Descriptive label next to the switch                       |
| `name`       | `string`               | `''`        | Native form field name                                     |
| `value`      | `string`               | `'on'`      | Submitted value when checked                               |
| `size`       | `'sm' \| 'md' \| 'lg'` | `'md'`      | Track and thumb size preset                                |
| `modelValue` | `boolean`              | `undefined` | Controlled boolean state (supports `v-model` two-way sync) |
| `checked`    | `boolean`              | `false`     | Uncontrolled initial checked state                         |
| `disabled`   | `boolean`              | `false`     | Disabled state                                             |
| `required`   | `boolean`              | `false`     | Required constraint                                        |
| `showStatus` | `boolean`              | `false`     | Display on/off status text                                 |
| `onLabel`    | `string`               | `'On'`      | Label shown when switched on                               |
| `offLabel`   | `string`               | `'Off'`     | Label shown when switched off                              |

## Events

| Event                | Payload                      | Description                                           |
| :------------------- | :--------------------------- | :---------------------------------------------------- |
| `@update:modelValue` | `(checked: boolean) => void` | Emitted synchronously on state change (for `v-model`) |
| `@change`            | `(checked: boolean) => void` | Emitted when the switch state toggles                 |

## CSS Tokens

| Token                | Default | Description                                                              |
| :------------------- | :------ | :----------------------------------------------------------------------- |
| `--lu-switch-width`  | `44px`  | Track width (`sm` `36px` / `lg` `52px`)                                  |
| `--lu-switch-height` | `24px`  | Track height (`sm` `20px` / `lg` `28px`; thumb scales with track height) |
