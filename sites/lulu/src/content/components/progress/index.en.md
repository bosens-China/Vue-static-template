---
title: Progress
tier: 0 B JS
usageCode: '<LuProgress label="Static HTML Output" :value="100" variant="success" />'
summary: 'Styled native HTML <progress> bar with semantic tones, label, and tabular-nums percentage readout.'
---

Zero-JS progress indicator built on the native `<progress>` element, suited for build progress, release completion, quota meters, and form completeness, with `tabular-nums` percentage alignment.

## Code Demos

:::demo semantic
title: Semantic Tones and Percentage Readout
description: Supports primary, success, warning, and danger tones with automatic percentage calculation.
:::

:::demo custom-max
title: Custom Maximum and Compact Bar
description: Customize the max baseline value and optionally hide the label and percentage text.
:::

## Props

| Name        | Type                                              | Default     | Description                               |
| :---------- | :------------------------------------------------ | :---------- | :---------------------------------------- |
| `value`     | `number`                                          | `0`         | Current progress value                    |
| `max`       | `number`                                          | `100`       | Maximum baseline value                    |
| `label`     | `string`                                          | `''`        | Label shown at the top-left of the bar    |
| `variant`   | `'primary' \| 'success' \| 'warning' \| 'danger'` | `'primary'` | Semantic fill color                       |
| `showValue` | `boolean`                                         | `true`      | Whether to show the right-side percentage |

## CSS Tokens

| Token                  | Default | Description                      |
| :--------------------- | :------ | :------------------------------- |
| `--lu-progress-height` | `8px`   | Track height of the progress bar |
| `--lu-progress-radius` | `999px` | Track and fill border radius     |
