---
title: Menu
tier: 0 B JS
usageCode: '<LuMenu mode="vertical" :items="[{ label: ''Quick Start'', href: ''../framework/docs/quick-start.html'' }]" active-href="../framework/docs/quick-start.html" />'
summary: 'Zero-JS vertical and horizontal navigation menu with groups, icons, badges, external links, and aria-current="page".'
---

Designed for documentation sidebars, blog category lists, and top navigation bars, rendering semantic `<nav><ul><li>` markup with automatic `aria-current="page"` detection (0 B JS). Enable `variant="tree"` and `collapsible` to render native `<details>`/`<summary>` collapsible trees with indented guide rails, still with **0 B JS**.

## Code Demos

:::demo menu-vertical
title: Vertical Grouped Sidebar Menu
description: Supports group headings, left active indicator bar, icons, badges, disabled items, and external links.
:::

:::demo menu-tree
title: Zero-JS Collapsible Tree (variant="tree" + collapsible)
description: Uses native details elements for group expand/collapse and right-aligned item counts with indented guide rails for doc sidebars.
:::

:::demo menu-horizontal
title: Horizontal Top Navigation Menu
description: Switch to mode="horizontal" for top bars with a bottom active indicator and automatic horizontal scrolling on narrow viewports.
:::

## Props

| Name          | Type                         | Default             | Description                                                                                          |
| :------------ | :--------------------------- | :------------------ | :--------------------------------------------------------------------------------------------------- |
| `mode`        | `'vertical' \| 'horizontal'` | `'vertical'`        | Menu layout direction                                                                                |
| `variant`     | `'default' \| 'tree'`        | `'default'`         | Visual variant: `'default'` uses pill hover/active backgrounds; `'tree'` uses indented guide rails   |
| `collapsible` | `boolean`                    | `false`             | Renders titled groups as native `<details>` collapsible sections in vertical mode (0 B JS)           |
| `defaultOpen` | `boolean`                    | `true`              | Default open state when `group.open` is omitted (groups containing the active item always open)      |
| `showCount`   | `boolean`                    | `false`             | Show tabular item count on group headers (prefers `group.count`, falls back to `group.items.length`) |
| `groups`      | `readonly LuMenuGroup[]`     | `[]`                | Grouped navigation entries (`{ title?, open?, count?, items }`)                                      |
| `items`       | `readonly LuMenuItem[]`      | `[]`                | Flat navigation item list (used when `groups` is not provided)                                       |
| `activeHref`  | `string`                     | `''`                | Target `href` matched to highlight the active item                                                   |
| `ariaLabel`   | `string`                     | `'Navigation menu'` | Accessible label on the outer `<nav>`                                                                |

> `LuMenuGroup` supports per-group `open?: boolean` (to override `defaultOpen`) and `count?: number` (for custom count badges such as nested subcategory totals).

## CSS Tokens

| Token                 | Default                 | Description                                               |
| :-------------------- | :---------------------- | :-------------------------------------------------------- |
| `--lu-menu-font-size` | `14px`                  | Menu item font size (defaults to `13.5px` in `tree` mode) |
| `--lu-menu-radius`    | `var(--ui-radius, 6px)` | Menu item border radius                                   |
