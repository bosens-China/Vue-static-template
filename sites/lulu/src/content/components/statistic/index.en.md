---
title: Statistic
tier: 0 B JS
usageCode: '<LuStatistic label="Static JS Size" value="0" suffix="B" trend="down" trend-text="-100%" variant="success" />'
summary: 'Zero-JS metric card with tabular-nums alignment, semantic trend badges, and #prefix, #suffix, and #footer slots.'
---

Metric card for hero stats walls, blog analytics, and KPI dashboards. Enforces `font-variant-numeric: tabular-nums` for crisp column alignment with **0 B JS**.

## Code Demos

:::demo statistic-basic
title: Metric Cards and Trend Badges
description: Arrange metrics in a grid with prefix, suffix, up/down/neutral trend badges, and a footer slot.
:::

:::demo statistic-variants
title: Semantic Variants, Center Alignment, and Borderless Style
description: Highlight key metrics via variant, center-align content with align="center", or drop borders with :bordered="false".
:::

:::demo statistic-plain
title: Editorial Plain Appearance and Text-Only Trends
description: Set appearance="plain" to remove card surfaces and trend pills, or keep the card while setting trend-appearance="plain".
:::

## Props

| Name              | Type                                                           | Default     | Description                                                                                             |
| :---------------- | :------------------------------------------------------------- | :---------- | :------------------------------------------------------------------------------------------------------ |
| `label`           | `string`                                                       | `''`        | Metric title label                                                                                      |
| `value`           | `string \| number`                                             | `''`        | Primary metric value                                                                                    |
| `prefix`          | `string`                                                       | `''`        | Value prefix text                                                                                       |
| `suffix`          | `string`                                                       | `''`        | Value suffix unit text                                                                                  |
| `trend`           | `'up' \| 'down' \| 'neutral'`                                  | `undefined` | Trend direction semantics                                                                               |
| `trendText`       | `string`                                                       | `''`        | Trend delta text (e.g. `+12.4%`)                                                                        |
| `description`     | `string`                                                       | `''`        | Supporting note next to the trend                                                                       |
| `variant`         | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | Semantic accent color on the value                                                                      |
| `appearance`      | `'card' \| 'subtle' \| 'plain'`                                | `undefined` | Surface style; inferred from `bordered` (`card` / `subtle`) when omitted, overrides `bordered` when set |
| `trendAppearance` | `'subtle' \| 'plain'`                                          | `undefined` | Trend badge style; follows `appearance` (`plain` defaults to text-only) unless overridden               |
| `bordered`        | `boolean`                                                      | `true`      | Show outer card border (legacy shorthand applied only when `appearance` is omitted)                     |
| `align`           | `'left' \| 'center'`                                           | `'left'`    | Content alignment                                                                                       |

## Slots

| Slot     | Description                                   |
| :------- | :-------------------------------------------- |
| `prefix` | Custom value prefix (overrides `prefix` prop) |
| `suffix` | Custom value suffix (overrides `suffix` prop) |
| `footer` | Bottom footer area (collapses when empty)     |

## CSS Tokens

| Token                  | Default                             | Description             |
| :--------------------- | :---------------------------------- | :---------------------- |
| `--lu-stat-padding`    | `20px`                              | Card inner padding      |
| `--lu-stat-radius`     | `calc(var(--ui-radius, 6px) + 6px)` | Card border radius      |
| `--lu-stat-value-size` | `32px`                              | Primary value font size |
