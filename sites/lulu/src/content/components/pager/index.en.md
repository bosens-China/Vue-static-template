---
title: Pager
tier: 0 B JS
usageCode: '<LuPager :prev="{ title: ''Quick Start'', href: ''../framework/docs/quick-start.html'' }" :next="{ title: ''Theming'', href: ''./theming.html'' }" />'
summary: 'Zero-JS previous/next article cards with responsive stacking and eager prerender hints on the next link.'
---

Sequential previous/next navigation cards for documentation pages and blog posts, supporting two-column desktop layouts, single-side alignment, and `data-prerender="eager"` hints for `vite-plugin-vue-static` (0 B JS; for numbered page lists, use [LuPagination](./lu-pagination.html)).

## Code Demos

:::demo pager-basic
title: Two-Column Previous and Next Cards
description: Displays titles and optional descriptions in an equal-width two-column grid on desktop, stacking into one column on narrow screens.
:::

:::demo pager-edge
title: First Page With Next Only (Right-Aligned)
description: When prev is null, desktop keeps right alignment while mobile removes the empty spacer automatically.
:::

## Props

| Name        | Type                  | Default             | Description                                                  |
| :---------- | :-------------------- | :------------------ | :----------------------------------------------------------- |
| `prev`      | `LuPagerLink \| null` | `null`              | Previous link data (`{ title, href, label?, description? }`) |
| `next`      | `LuPagerLink \| null` | `null`              | Next link data (`{ title, href, label?, description? }`)     |
| `prevLabel` | `string`              | `'Previous'`        | Default label above the previous card                        |
| `nextLabel` | `string`              | `'Next'`            | Default label above the next card                            |
| `prerender` | `boolean`             | `true`              | Attach `data-prerender="eager"` to the `next` link           |
| `ariaLabel` | `string`              | `'Page navigation'` | Accessible label on the outer `<nav>`                        |

## CSS Tokens

| Token                | Default                             | Description                      |
| :------------------- | :---------------------------------- | :------------------------------- |
| `--lu-pager-gap`     | `16px`                              | Gap between the two pager cards  |
| `--lu-pager-padding` | `16px 18px`                         | Inner padding of each pager card |
| `--lu-pager-radius`  | `calc(var(--ui-radius, 6px) + 2px)` | Border radius of pager cards     |
