---
title: Range
tier: Interactive
usageCode: '<LuRange v-model="radius" label="Border radius" :min="0" :max="16" unit="px" />'
summary: 'Styled native <input type="range"> slider with active progress track and live tabular-nums value display.'
---

Continuous numeric slider built on native `<input type="range">`, suited for border radius, font size, concurrency, and threshold controls. Keeps the primary active track fill and `tabular-nums` readout synchronized during mouse dragging and arrow-key stepping.

## Code Demos

:::demo range-interactive
title: Stepped Slider and Live Readout
description: Dragging the thumb updates the filled track and outputs a live tabular-nums reading with units.
:::

## Props

| Name         | Type      | Default     | Description                                                     |
| :----------- | :-------- | :---------- | :-------------------------------------------------------------- |
| `id`         | `string`  | `''`        | Custom native `id` (auto-generated when empty)                  |
| `label`      | `string`  | `''`        | Field label on the left of the slider                           |
| `name`       | `string`  | `''`        | Native form field name                                          |
| `min`        | `number`  | `0`         | Minimum value                                                   |
| `max`        | `number`  | `100`       | Maximum value                                                   |
| `step`       | `number`  | `1`         | Step increment                                                  |
| `modelValue` | `number`  | `undefined` | Controlled numeric value (supports `v-model` and reactive sync) |
| `value`      | `number`  | `50`        | Uncontrolled initial value                                      |
| `unit`       | `string`  | `''`        | Suffix unit for readout and ticks (such as `'px'` or `'%'`)     |
| `disabled`   | `boolean` | `false`     | Disable slider interaction                                      |

## Events

| Event                | Payload                   | Description                                           |
| :------------------- | :------------------------ | :---------------------------------------------------- |
| `@update:modelValue` | `(value: number) => void` | Emitted synchronously on value change (for `v-model`) |
| `@change`            | `(value: number) => void` | Emitted live as the slider value changes              |

## CSS Tokens

| Token                     | Default | Description                |
| :------------------------ | :------ | :------------------------- |
| `--lu-range-track-height` | `6px`   | Height of the slider track |
