export interface EnLuluGuideEntry {
  title: string
  group: string
  summary: string
  markdownBody: string
}

export const enLuluGuides: Record<string, EnLuluGuideEntry> = {
  'getting-started': {
    title: 'Quick Start',
    group: 'Guides',
    summary:
      'Install @vue-static-template/lulu, load tokens.css, and import 54 zero-VDOM Vue 3 SFC components on demand by subpath.',
    markdownBody: `## Introduction

**LuLu Static** (\`@vue-static-template/lulu\`) is the official zero-VDOM component library for \`vite-plugin-vue-static\`. Rebuilt on LuLu UI (Edge) visual and interaction semantics, it ships **54 exported components** across 8 categories (Basic, Layout, Navigation, Form, Content & Docs, Data & Marketing, Overlay, and Feedback).

- **Zero VDOM runtime**: No \`vue\` runtime package required. Static components compile to **0 B JS**, and interactive components compile to fine-grained native DOM bindings.
- **Exact subpath imports**: Import individual \`.vue\` SFCs through \`package.json#exports\`. Unused components, icons, and styles never enter your build output.
- **Native CSS design tokens**: Zero Tailwind, UnoCSS, or CSS preprocessor dependency. Light and dark modes and local token overrides work out of the box.

> If you have not set up \`vite-plugin-vue-static\` yet, see [Quick Start](../docs/quick-start.html) and [SFC Syntax Constraints](../../docs/syntax.html) first.

## Installation

Install the library in a project configured with \`vite-plugin-vue-static\` (\`>= 0.23.0\`):

\`\`\`bash
pnpm add @vue-static-template/lulu
\`\`\`

The package declares \`vite-plugin-vue-static\` as a peer dependency and bundles only \`async-validator\` for form validation. No extra \`vue\` or CSS plugin is needed.

## Load Tokens & Import Components

Import \`tokens.css\` once in your root layout (for example \`src/pages/layout.vue\`), then import only the components each page needs by subpath:

\`\`\`vue
<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
</script>

<template>
  <LuSpace size="md" align="center">
    <LuButton variant="primary" icon="zap">Start Build</LuButton>
    <LuPopover title="Deploy now?" :confirm="true" confirm-variant="primary">
      <template #trigger>
        <LuButton variant="default">Confirm Popover</LuButton>
      </template>
    </LuPopover>
  </LuSpace>
</template>
\`\`\`

> Under Vite's default \`build.cssCodeSplit: true\`, importing \`@vue-static-template/lulu/tokens.css\` in your root layout extracts it cleanly into the shared \`assets/css/common-[hash].css\` with 0 B JS.

## Automatic Zero-VDOM Tiering

You do not need server/client directives. The compiler automatically classifies each component based on whether it uses client-side reactive state:

| Compilation Tier | Representative Components | Output Profile |
| :--- | :--- | :--- |
| Static (0 B JS) | \`LuButton\`, \`LuIcon\`, \`LuTag\`, \`LuKbd\`, \`LuAvatar\`, \`LuBadge\`, \`LuDivider\`, \`LuCard\`, \`LuSpace\`, \`LuContainer\`, \`LuGrid\`, \`LuLayout\`, \`LuScrollbar\`, \`LuConfigProvider\`, \`LuMenu\`, \`LuPager\`, \`LuCollapse\`, \`LuRadio\`, \`LuCheckbox\`, \`LuProse\`, \`LuSteps\`, \`LuCompare\`, \`LuTimeline\`, \`LuStatistic\`, \`LuMarquee\` | Semantic HTML and scoped CSS only with no \`<script>\`. Accordions, radios, and checkboxes lean on native \`<details name>\` and \`<input>\`. |
| Fine-grained interactive | \`LuPagination\`, \`LuTab\`, \`LuDialog\`, \`LuDrawer\`, \`LuPopover\`, \`LuSegmented\`, \`LuDrop\`, \`LuSwitch\`, \`LuInput\`, \`LuSelect\`, \`LuTable\`, \`LuForm\`, \`LuCommand\`, \`LuToc\`, \`LuBackTop\` | Compiled to direct DOM bindings. Dialogs, drawers, and popovers use native \`<dialog>\` and Popover API Top Layer, sharing the lightweight signal core on demand. |

## On-Demand Icons & Shared Types

- **Tree-shaken icons**: \`LuIcon\` statically inlines only the built-in SVG paths your site uses. Register custom icons with \`defineIcon()\`:

\`\`\`ts
import { defineIcon } from '@vue-static-template/lulu/utils/icons'

export const RocketIcon = defineIcon([
  'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2',
  'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2',
])
\`\`\`

- **Zero-runtime type entry**: Import component options, validation rules, and theme types from \`@vue-static-template/lulu/types\`:

\`\`\`ts
import type {
  FieldValidationRule,
  LuConfigOptions,
  LuMenuGroup,
  LuPagerLink,
  LuSelectOption,
  LuTableColumn,
  LuThemeMode,
} from '@vue-static-template/lulu/types'
\`\`\`

## Next Steps

- [Theming & Typography](./theming.html): Learn the three-layer CSS token system, dark mode, \`buildThemeInitScript()\`, \`LuConfigProvider\`, and \`prose.css\`.
- [Component Overview](./index.html): Browse all 8 component categories and interactive examples.
- [Building Zero-VDOM Component Libraries](../../docs/components.html): Read how to author custom components with the same compile-time model.`,
  },
  theming: {
    title: 'Theming & Typography',
    group: 'Guides',
    summary:
      'Three-layer native CSS design tokens (--ui-* to --lu-*), auto/light/dark color modes, lightweight useColorMode(), buildThemeInitScript(), LuConfigProvider, and prose.css.',
    markdownBody: `## Three-Layer CSS Design Tokens

All 54 components read from three layers of native CSS custom properties so global theming and local overrides work through plain CSS inheritance (**0 B JS**):

\`\`\`text
Layer 1 · Global Tokens (--ui-*)      Brand palette, semantic colors, radii, control height, font size, spacing, timing
   ↓ CSS inheritance & var()
Layer 2 · Semantic Tokens (--ui-*)    Canvas & overlay surfaces, heading/body/muted ink, borders, focus ring, selected state
   ↓ var(--lu-xxx, var(--ui-yyy, fallback))
Layer 3 · Component Tokens (--lu-*)   Per-component size, radius, padding, and surface overrides
\`\`\`

- **Override \`--ui-*\`**: Updates brand color, radius, control height, and dark surfaces across every component at once.
- **Override \`--lu-*\`**: Adjusts only one component (for example \`--lu-button-radius: 999px\` for pill buttons without affecting inputs).
- **Derived variables**: \`--ui-focus-ring\` and \`--ui-list-selected\` derive from \`--ui-blue\` on \`:root\` and \`html.dark\`. For scoped subtrees with a different brand color, use \`<LuConfigProvider primary-color="...">\` so derived tokens update together.

## Auto / Light / Dark Mode with useTheme()

\`useTheme()\` defaults to **\`auto\`** (following system preference), supports \`auto\` / \`light\` / \`dark\`, mirrors state onto \`<html>\` via \`class="dark"\`, \`data-theme\`, \`data-lu-theme\`, and \`data-theme-mode\`, and persists under \`localStorage\` key \`lulu-theme-mode\`.

\`\`\`vue
<script setup lang="ts">
import { useTheme } from '@vue-static-template/lulu/composables/useTheme'
import type { LuThemeMode } from '@vue-static-template/lulu/types'

const { mode, isDark, setMode, toggleDark, toggleMode, selectPreset, setRadius, resetTheme } =
  useTheme()

function switchMode(next: LuThemeMode) {
  setMode(next)
}
</script>

<template>
  <!-- Instant light/dark flip, even when currently in auto mode -->
  <button type="button" @click="toggleDark">
    Toggle theme ({{ isDark ? 'Dark' : 'Light' }})
  </button>
  <!-- Cycle auto -> light -> dark -->
  <button type="button" @click="toggleMode">Mode: {{ mode }}</button>
  <button type="button" @click="switchMode('auto')">System</button>
</template>
\`\`\`

| Name | Type | Description |
| :--- | :--- | :--- |
| \`mode\` | \`Ref<LuThemeMode>\` | Active mode (\`'auto' \\| 'light' \\| 'dark'\`) |
| \`isDark\` | \`ComputedRef<boolean>\` | Whether dark mode is currently effective |
| \`setMode\` | \`(next: LuThemeMode) => void\` | Switch to a specific theme mode |
| \`toggleDark\` | \`() => void\` | Flip immediately between \`light\` and \`dark\` |
| \`toggleMode\` | \`() => void\` | Cycle through \`auto -> light -> dark\` |
| \`selectPreset\` | \`(presetId: string) => void\` | Apply a built-in brand preset (\`'lulu-blue'\`, \`'emerald'\`, \`'indigo'\`) |
| \`setRadius\` | \`(px: number) => void\` | Update global base radius \`--ui-radius\` |
| \`resetTheme\` | \`() => void\` | Clear custom overrides and reset to \`auto\` |

## Zero-Flash Hydration: buildThemeInitScript()

To prevent a flash of light theme before scripts load on static multi-page sites, inject \`buildThemeInitScript()\` into every page's \`<head>\` via Vite \`transformIndexHtml\`:

\`\`\`ts
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'

function injectThemeInitScript(): Plugin {
  return {
    name: 'site-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildThemeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  plugins: [injectThemeInitScript(), vueStatic()],
})
\`\`\`

## Lightweight Color Mode Only

If your docs or blog only need \`auto\` / \`light\` / \`dark\` switching without preset palettes or CSS snippet builders, use the lighter entries below. They share the same \`lulu-theme-mode\` key, \`html.dark\` / \`data-theme*\` attributes, and \`lulu-theme-updated\` event as \`useTheme()\`:

- **Vanilla DOM helper (\`@vue-static-template/lulu/utils/color-mode\`)**: Zero reactivity dependency. Call \`bindColorModeToggle()\` directly on a button and inject \`buildColorModeInitScript()\` into \`<head>\`.

\`\`\`ts
import {
  bindColorModeToggle,
  buildColorModeInitScript,
} from '@vue-static-template/lulu/utils/color-mode'

const cleanup = bindColorModeToggle(document.querySelector('#theme-btn'), {
  behavior: 'toggleDark', // or 'cycle' (auto -> light -> dark)
})
\`\`\`

- **Lightweight composable (\`@vue-static-template/lulu/composables/useColorMode\`)**: Exposes \`mode\`, \`resolvedMode\`, \`isDark\`, \`modeLabel\`, \`setMode\`, \`toggleMode\`, and \`toggleDark\`.

\`\`\`vue
<script setup lang="ts">
import { useColorMode } from '@vue-static-template/lulu/composables/useColorMode'

const { modeLabel, isDark, toggleDark, toggleMode } = useColorMode()
</script>

<template>
  <button type="button" @click="toggleDark">{{ isDark ? 'Dark' : 'Light' }}</button>
  <button type="button" @click="toggleMode">{{ modeLabel }}</button>
</template>
\`\`\`

## Global CSS Overrides & Core Tokens

Load your custom stylesheet after \`@vue-static-template/lulu/tokens.css\` to customize your brand with **0 B JS**:

\`\`\`css
/* theme.css - imported after tokens.css */
:root {
  --ui-blue: #109966;
  --ui-dark-blue: #0a754d;
  --ui-radius: 6px;
  --ui-component-height: 38px;
  --ui-font: 14px;
  --lu-button-radius: 999px;
}

html.dark {
  --ui-blue: #34d399;
  --ui-dark-blue: #10b981;
  --ui-page-bg: #09090b;
  --ui-white: #111113;
}
\`\`\`

| Token | Light Default | Dark Default | Purpose |
| :--- | :--- | :--- | :--- |
| \`--ui-blue\` | \`#2a80eb\` | \`#3b82f6\` | Brand accent for primary buttons, links, active states, and focus highlights |
| \`--ui-dark-blue\` | \`#0057c3\` | \`#60a5fa\` | Hover and active brand accent |
| \`--ui-green\` | \`#1cad70\` | \`#22c55e\` | Success semantic color |
| \`--ui-orange\` | \`#f59b00\` | \`#f59e0b\` | Warning semantic color |
| \`--ui-red\` | \`#eb4646\` | \`#ef4444\` | Danger and error semantic color |
| \`--ui-page-bg\` | \`#ffffff\` | \`#09090b\` | Root page canvas background |
| \`--ui-white\` | \`#ffffff\` | \`#111113\` | Surface background for cards, drawers, dialogs, and controls |
| \`--ui-light\` | \`#f7f9fa\` | \`#131316\` | Subtle surface for sidebars and table headers |
| \`--ui-heading\` | \`#1e2433\` | \`#fafafa\` | Heading and emphasis text color |
| \`--ui-dark\` | \`#4c5161\` | \`#d4d4d8\` | Default body text color |
| \`--ui-gray\` | \`#767f90\` | \`#a1a1aa\` | Secondary descriptions and placeholders |
| \`--ui-border\` | \`#d0d0d5\` | \`#27272a\` | Primary control and container border |
| \`--ui-light-border\` | \`#ededef\` | \`#1c1c20\` | Subtle dividers and hairlines |
| \`--ui-radius\` | \`4px\` | inherited | Global base border radius |
| \`--ui-component-height\` | \`40px\` | inherited | Base height for buttons, inputs, and selects |
| \`--ui-font\` | \`14px\` | inherited | Base component font size |
| \`--ui-space\` | \`12px\` | inherited | Default component spacing unit |
| \`--ui-animate-time\` | \`0.2s\` | inherited | Transition duration |

## Local Overrides: LuConfigProvider

\`<LuConfigProvider>\` writes inline CSS variables and \`data-lu-theme\` directly on its wrapper element (**strictly 0 B JS**). No runtime context is needed to nest light/dark cards or compact forms. Passing \`primary-color\` automatically derives \`--ui-dark-blue\`, \`--ui-focus-ring\`, and \`--ui-list-selected\`:

\`\`\`vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import type { LuConfigOptions } from '@vue-static-template/lulu/types'

const compactTokens: LuConfigOptions['tokens'] = {
  '--lu-button-radius': '999px',
  '--lu-input-padding-x': '10px',
}
</script>

<template>
  <LuConfigProvider
    theme="dark"
    size="sm"
    :radius="6"
    primary-color="#109966"
    motion="fast"
    :tokens="compactTokens"
    surface
  >
    <LuButton variant="primary">Compact pill button</LuButton>
    <LuInput placeholder="Scoped dark compact input" />
  </LuConfigProvider>
</template>
\`\`\`

See [LuConfigProvider](./lu-config-provider.html) for full props and nested examples.

## Markdown Typography & API Tables: prose.css

For docs sites, blogs, and changelogs, import the zero-JS stylesheet \`@vue-static-template/lulu/prose.css\` (styles both \`.lu-prose\` and \`.md-prose\`):

\`\`\`vue
<script setup lang="ts">
import '@vue-static-template/lulu/prose.css'
import LuProse from '@vue-static-template/lulu/LuProse.vue'
</script>

<template>
  <LuProse :html="articleHtml" :copyable="true" :zoomable="true" />
</template>
\`\`\`

\`prose.css\` includes:

- **Article rhythm**: Heading scale, hover anchors with \`scroll-margin-top\`, blockquotes, task lists, footnotes, and \`<details>\` folds.
- **Dual-theme code blocks**: Supports Shiki \`github-light\` / \`github-dark\` (\`defaultColor: false\`) automatic switching and \`.md-code-wrap\` copy buttons.
- **Responsive tables**: Standard tables scroll horizontally with a sticky first column on mobile (\`<= 768px\`); tables marked with \`.md-table--api\` reflow into stacked property cards in pure CSS (**0 B JS**).

Combine with [LuProse](./lu-prose.html), [LuCodeBlock](./lu-code-block.html), [LuToc](./lu-toc.html), and [LuPager](./lu-pager.html) to build complete reading experiences with zero VDOM.`,
  },
}
