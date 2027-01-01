import type { StaticFilesMap } from 'vite-plugin-vue-static'

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'

export function createHomeLlmsFiles(siteOrigin = DEFAULT_SITE_ORIGIN): StaticFilesMap {
  const baseUrl = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`

  const llmsIndex = [
    '# Vue Static Template',
    '',
    '> Compile-time Vue 3 static site generator (SSG) on Vite 8. Production builds default to hashed, minified HTML/CSS/JS (with opt-in readable output); pure static pages emit 0 B JS and interactive islands compile to fine-grained native JS with zero VDOM and zero hydration.',
    '',
    '## Full Context',
    '',
    `- [Full Documentation Bundle (llms-full.txt)](${baseUrl}llms-full.txt): Combined Markdown covering the Core Framework, LuLu UI, and Hooks.`,
    '',
    '## Documentation Sub-Sites (llms.txt)',
    '',
    `- [Framework Guide & API Index](${baseUrl}framework/llms.txt): Vite 8 plugin, SFC syntax, reactivity tiers, routing, CLI, Node.js compiler, and Core API.`,
    `- [Framework Full Context](${baseUrl}framework/llms-full.txt): Complete Markdown bundle for the core framework and packages.`,
    `- [LuLu UI Component Library Index](${baseUrl}lulu/llms.txt): Source-level zero-VDOM Vue 3 SFC component library (@vue-static-template/lulu).`,
    `- [LuLu UI Full Context](${baseUrl}lulu/llms-full.txt): Complete Markdown bundle for LuLu UI guides and components.`,
    `- [Hooks & Composables Index](${baseUrl}hooks/llms.txt): Lightweight browser composables and defineStore persistence (@vue-static-template/use).`,
    `- [Hooks Full Context](${baseUrl}hooks/llms-full.txt): Complete Markdown bundle for @vue-static-template/use.`,
    '',
    '## Key Web Entry Points',
    '',
    `- [Framework Guide](${baseUrl}framework/docs/introduction.html): Core mental model, quick start, and recipes.`,
    `- [API Reference](${baseUrl}framework/api/): Complete symbol dictionary for macros, reactivity, Vite plugin, and packages.`,
    `- [Online Playground](${baseUrl}framework/playground/): Live in-browser SFC compiler and output inspector.`,
    `- [LuLu UI Overview](${baseUrl}lulu/): Interactive catalog of zero-VDOM components and theme system.`,
    `- [Hooks Overview](${baseUrl}hooks/): State, storage, async timing, defineStore, and DOM observer composables.`,
    '',
  ].join('\n')

  return {
    'llms.txt': llmsIndex,
  }
}
