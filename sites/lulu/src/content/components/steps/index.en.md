---
title: Steps
tier: 0 B JS
usageCode: '<LuSteps :items="[{ title: ''Install'' }, { title: ''Configure'' }, { title: ''Build'' }]" :current="1" />'
summary: 'Zero-JS semantic <ol> step guide supporting vertical/horizontal layouts, numbered dots, custom icons, and badges.'
---

Displays installation guides, multi-step workflows, or sequential reading progress. Built with semantic `<ol>` markup and pure CSS connector lines for **0 B JS**, automatically switching horizontal layouts to vertical on screens `<= 720px`.

## Code Demos

:::demo steps-basic
title: Vertical Steps and Status Badges
description: Automatically derives finished, active, and pending states from current, or accepts explicit status="error" and custom icons per item.
:::

:::demo steps-horizontal
title: Horizontal Flow and Responsive Collapse
description: Renders an equal-width horizontal row on desktop and switches to vertical on narrow screens; set :numbered="false" for minimal dots.
:::

:::demo steps-plain
title: Editorial Plain Variant and Text-Only Badges
description: Uses variant="plain" on the left to drop dot halos, fills, and badge pills, or badge-appearance="plain" on the right to simplify badges alone.
:::

## Props

| Name              | Type                         | Default      | Description                                                                              |
| :---------------- | :--------------------------- | :----------- | :--------------------------------------------------------------------------------------- |
| `items`           | `readonly LuStepItem[]`      | `[]`         | Step items with `title` and optional `description`, `badge`, `status`, and `icon`        |
| `direction`       | `'vertical' \| 'horizontal'` | `'vertical'` | Layout direction (horizontal automatically switches to vertical at `<= 720px`)           |
| `variant`         | `'default' \| 'plain'`       | `'default'`  | Visual style; `plain` removes dot halos/fills and defaults to text-only badges           |
| `badgeAppearance` | `'subtle' \| 'plain'`        | `undefined`  | Badge surface style; follows `variant` (`plain` defaults to text-only) unless overridden |
| `current`         | `number`                     | `undefined`  | Active step index (0-based; automatically derives states when item `status` is omitted)  |
| `numbered`        | `boolean`                    | `true`       | Show `01`, `02` numbered step circles                                                    |
| `ariaLabel`       | `string`                     | `'Steps'`    | Accessible label on the `<ol>` element                                                   |

## CSS Tokens

| Token                 | Default | Description                            |
| :-------------------- | :------ | :------------------------------------- |
| `--lu-steps-dot-size` | `32px`  | Diameter of numbered/icon step circles |
| `--lu-steps-gap`      | `22px`  | Vertical spacing between steps         |
