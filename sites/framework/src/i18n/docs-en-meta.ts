export interface EnDocMetaEntry {
  group: string
  title: string
  navTitle: string
  summary: string
}

export const enDocMeta: Record<string, EnDocMetaEntry> = {
  introduction: {
    group: 'Getting Started',
    title: 'Design Philosophy & Package Guide',
    navTitle: 'Introduction',
    summary:
      'Author static websites with Vue 3 SFCs and compile directly into native HTML, CSS, and on-demand JS. Start with the mental model and pick the right package.',
  },
  'quick-start': {
    group: 'Getting Started',
    title: 'Quick Start',
    navTitle: 'Quick Start',
    summary:
      'Spin up your first static Vue 3 site on Vite 8: scaffold a true 0 B JS starter, write a static page, and inspect a live interactive island.',
  },
  ai: {
    group: 'Getting Started',
    title: 'AI & Agent Skill',
    navTitle: 'AI & Skill',
    summary:
      'Install the official Agent Skill and pair it with llms.txt and JSON diagnostics so AI coding assistants produce valid SFCs on the first pass.',
  },
  syntax: {
    group: 'Core Guide',
    title: 'Templates, Slots & Static Syntax',
    navTitle: 'Template Syntax',
    summary:
      'Single canonical Vue 3.5 SFC syntax: typed script blocks, native CSS, attribute binding, compile-time branching, $slots pruning, and useId().',
  },
  reactivity: {
    group: 'Core Guide',
    title: 'Reactivity & Composables',
    navTitle: 'Reactivity',
    summary:
      'From 0 B scalar erasure to the ~3.7 KB lazy Proxy kernel: ref(), computed(), watch(), event handling, dynamic v-if/v-for, and useXxx composables.',
  },
  'css-and-unocss': {
    group: 'Core Guide',
    title: 'CSS, UnoCSS & Style Imports',
    navTitle: 'CSS & UnoCSS',
    summary:
      'Predictable 5-layer CSS cascade, <style scoped>, shared CSS imports, relative url() rewriting, automatic UnoCSS scanning, and Lightning CSS minification.',
  },
  'layouts-and-routing': {
    group: 'Core Guide',
    title: 'Routing, Layouts & i18n',
    navTitle: 'Routing & Layouts',
    summary:
      'File-based routing under src/pages/, (group)/ route groups, nested layout.vue shells, batch .paths.ts, type-safe href(), and native i18n locales.',
  },
  'vite-build': {
    group: 'Core Guide',
    title: 'Vite 8 Build, Assets & Endpoints',
    navTitle: 'Vite 8 Build',
    summary:
      'Layout A output, Vite build.assetsDir isolation, hashing and formatting defaults, native Vite 8 config loading, files() endpoints, and build gates.',
  },
  'best-practices': {
    group: 'Core Guide',
    title: 'Performance & Static Islands',
    navTitle: 'Performance',
    summary:
      'Keep page shells static, scope reactive state to leaf islands, avoid client prop serialization bloat, and separate Node build utils from browser code.',
  },
  'recipe-nav': {
    group: 'Recipes',
    title: 'Navigation & Active State',
    navTitle: 'Navigation',
    summary:
      'Build static multi-page navigation bars and sidebars with href() and usePage().pathname with zero client JavaScript.',
  },
  'recipe-blog': {
    group: 'Recipes',
    title: 'Blog TOC, Prev/Next & Pagination',
    navTitle: 'Blog & Pagination',
    summary:
      'Combine @vue-static-template/markdown getPages() and usePage().headings to render static blog lists, pagination, and article tables of contents.',
  },
  'recipe-frontmatter': {
    group: 'Recipes',
    title: 'Frontmatter Validation',
    navTitle: 'Frontmatter',
    summary:
      'Wire Zod, Valibot, or custom schemas into markdown({ validateFrontmatter }) so page rendering and getPages() share validated data.',
  },
  'recipe-feeds': {
    group: 'Recipes',
    title: 'RSS, Sitemap & Static Endpoints',
    navTitle: 'RSS & Sitemap',
    summary:
      'Emit rss.xml, sitemap.xml, and robots.txt via .ts endpoints under src/pages/ while reusing getPages() collections.',
  },
  'recipe-images': {
    group: 'Recipes',
    title: 'Images, CLS Prevention & Formats',
    navTitle: 'Images & CLS',
    summary:
      'Enable zero-dependency imageDimensions: true to fill width/height automatically, and pair with vite-imagetools when WebP/AVIF transcoding is needed.',
  },
  'static-search': {
    group: 'Recipes',
    title: 'Static Site Search',
    navTitle: 'Static Search',
    summary:
      'Choose between lazy-loaded JSON command indexes for small/medium sites and Pagefind for large documentation portals.',
  },
  'recipe-interaction': {
    group: 'Recipes',
    title: 'Theme Toggle, Stores & Forms',
    navTitle: 'Themes & Forms',
    summary:
      'Share persisted state with anti-flash hydration via defineStore(), close menus with useClickOutside, and handle static forms cleanly.',
  },
  'recipe-browser-libs': {
    group: 'Recipes',
    title: 'Remote APIs & 3rd-Party Libraries',
    navTitle: 'Browser Libraries',
    summary:
      'Fetch client data with useAsyncAction and mount chart, map, or editor libraries safely via useTemplateRef() and dynamic import().',
  },
  'recipe-deploy': {
    group: 'Recipes',
    title: 'Deployment & Auditing Unexpected JS',
    navTitle: 'Deployment',
    summary:
      'Deploy to GitHub Pages, Cloudflare, or Netlify with subpath base support, and trace unexpected client scripts with reportStatic and strictStatic.',
  },
  typescript: {
    group: 'Tooling & Integration',
    title: 'TypeScript 7.1 & Editor Setup',
    navTitle: 'TypeScript',
    summary:
      'Zero-Vue typechecking via the built-in TypeScript 7.1 Content Mapper, .vue-static/routes.d.ts route inference, and generic component checks.',
  },
  oxlint: {
    group: 'Tooling & Integration',
    title: 'Oxlint & vue-static check',
    navTitle: 'Oxlint & Check',
    summary:
      'Pair Oxlint with the vite-plugin-vue-static/oxlint macro rule and vue-static check --full for fast Rust-native static validation.',
  },
  formatting: {
    group: 'Tooling & Integration',
    title: 'Code Formatting',
    navTitle: 'Formatting',
    summary:
      'Keep built HTML and business JS readable with the built-in formatter or plug in Oxfmt / Prettier via the format callback.',
  },
  components: {
    group: 'Tooling & Integration',
    title: 'Zero-VDOM Component Libraries',
    navTitle: 'Component Libs',
    summary:
      'Use @vue-static-template/lulu out of the box or author your own zero-VDOM .vue component library with single-root fallthrough and CSS tokens.',
  },
  'node-compiler': {
    group: 'Tooling & Integration',
    title: 'Node.js Programmatic API',
    navTitle: 'Node.js API',
    summary:
      'Compile .vue files in memory with zero Vite dependency via @vue-static-template/node for HTML emails, offline reports, and custom pipelines.',
  },
  'core-and-browser': {
    group: 'Tooling & Integration',
    title: 'Core & Browser Compiler',
    navTitle: 'Core & Browser',
    summary:
      'Use @vue-static-template/core with a custom StaticDataResolver or compile SFCs live in the browser via @vue-static-template/core/browser.',
  },
  troubleshooting: {
    group: 'Troubleshooting',
    title: 'Compile Limits & Error Reference',
    navTitle: 'Error Reference',
    summary:
      'Complete reference of intentional compile-time boundaries, diagnostic error codes, and concrete fixes.',
  },
}
