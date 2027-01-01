import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const typescriptDocs: DocEntry[] = [
  {
    slug: 'typescript',
    ...enDocMeta.typescript!,
    sections: [
      {
        id: 'tsconfig',
        heading: 'Setup (TypeScript 7.1 Content Mapper)',
        paragraphs: [
          'Add one client types reference in `src/env.d.ts`, then configure `contentMappers` and `.vue-static/**/*.d.ts` in `tsconfig.json`.',
          'Without installing `vue` or Volar, native `tsc` typechecks `.vue` `<script setup>`, `<template>` expressions, generic components, and `href()` routes.',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/env.d.ts',
            content: '/// <reference types="vite-plugin-vue-static/client" />',
          },
          {
            lang: 'json',
            title: 'tsconfig.json',
            content: `{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "paths": { "@/*": ["./src/*"] },
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "allowImportingTsExtensions": true,
    "isolatedModules": true
  },
  "contentMappers": [{ "package": "vite-plugin-vue-static" }],
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", ".vue-static/**/*.d.ts"]
}`,
          },
        ],
        tip: {
          variant: 'default',
          title: 'Client Types Outside Vite',
          body: 'When using `@vue-static-template/node` or `@vue-static-template/core` standalone, reference `@vue-static-template/node/client` or `@vue-static-template/core/client`. See [Import Sources & client.d.ts](../api/reactivity-utilities.html#imports-and-client-types).',
        },
      },
      {
        id: 'typecheck-and-paths',
        heading: 'Commands & --runExternalCode',
        paragraphs: [
          'As a security boundary, TypeScript 7.1 does not execute third-party mappers declared in `tsconfig.json` by default; pass `--runExternalCode` in trusted repositories to enable the local `vite-plugin-vue-static` Content Mapper.',
          'Wrap it in `package.json` scripts so daily checks stay `pnpm typecheck` and `pnpm verify`.',
          'Wrap `.paths.ts` exports in `definePaths()` for full `params`, `props`, and `meta` typechecking. Before `.vue-static/routes.d.ts` exists on a cold start, the Content Mapper injects route inference in memory automatically.',
        ],
        codes: [
          {
            lang: 'json',
            title: 'package.json',
            content: `{
  "scripts": {
    "typecheck": "tsc --noEmit --runExternalCode",
    "verify": "vue-static check --full && pnpm typecheck && oxlint . && vite build"
  }
}`,
          },
          {
            lang: 'ts',
            title: 'src/pages/docs/[slug].paths.ts',
            content: `import { definePaths } from 'vite-plugin-vue-static'
import { docArticles } from '@/data/docs'

export default definePaths(() =>
  docArticles.map((article) => ({
    params: { slug: article.slug },
    props: { article },
    meta: { title: \`\${article.title} · Docs\`, description: article.summary },
  })),
)`,
          },
        ],
      },
      {
        id: 'auto-import-and-troubleshooting',
        heading: 'Optional Auto-Import & Common Fixes',
        paragraphs: [
          'The four Vue 3 compiler macros (`defineProps`, `defineEmits`, `defineSlots`, `defineModel`) are always global. Import other primitives explicitly from `vite-plugin-vue-static`, or configure `unplugin-auto-import` if preferred (omit the 4 native macros from auto-import lists).',
        ],
        table: {
          headers: ['Issue', 'Cause & Fix'],
          rows: [
            [
              '`UNSUPPORTED_VUE_IMPORT`',
              'Runtime imports from `vue` are disallowed inside `.vue` (`import type` is allowed); import from `vite-plugin-vue-static` instead',
            ],
            [
              '`TS2882` on CSS side-effect imports',
              'Ensure `src/env.d.ts` includes `vite-plugin-vue-static/client` and `tsconfig.json` `include` covers `.vue-static/**/*.d.ts`',
            ],
            [
              'Legacy TS 5 / Volar teams using `vue-tsc`',
              'Install `vue-tsc`, `vue`, and a single pinned `@vue/reactivity` in `devDependencies`, and exclude `^vue$` auto-imports in `.vscode/settings.json`',
            ],
          ],
        },
      },
    ],
  },
]

export const formattingDocs: DocEntry[] = [
  {
    slug: 'formatting',
    ...enDocMeta.formatting!,
    sections: [
      {
        id: 'source-formatting',
        heading: 'Source Formatting vs. Output Formatting',
        paragraphs: [
          'Format `src/` source files with Rust-native **Oxfmt** (from the same toolchain family as Vite 8).',
          'Production builds minify outputs by default; when minification is turned off (`minifyHtml: false`, `build: { minify: false, cssMinify: false }`), `dist/` files are formatted cleanly by the built-in formatter (`format: true`).',
        ],
        table: {
          headers: ['Stage', 'Tool / Option', 'Scope'],
          rows: [
            [
              'Authoring & CI',
              'Oxfmt (`.oxfmtrc.json`)',
              '`.vue`, `.ts`, `.css`, `.json`, and `.md` under `src/`',
            ],
            [
              'Build output',
              '`vueStatic({ format })`',
              'Unminified `dist/` HTML, business JS, and CSS (production minifies by default)',
            ],
          ],
        },
        codes: [
          {
            lang: 'json',
            title: '.oxfmtrc.json',
            content: `{
  "$schema": "./node_modules/oxfmt/configuration_schema.json",
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100
}`,
          },
          {
            lang: 'bash',
            title: 'commands',
            content: `pnpm add -D oxfmt
pnpm exec oxfmt --check .
pnpm exec oxfmt --write .`,
          },
        ],
      },
      {
        id: 'output-formatting',
        heading: 'The format Option & Custom Callbacks',
        paragraphs: [
          'The built-in formatter indents HTML by 2 spaces while preserving `<pre>`, `<script>`, and `<style>` blocks verbatim across both Node.js and browser entries. Pass a custom callback to run `oxfmt` on emitted files if needed.',
        ],
        table: {
          headers: ['format Value', 'Behavior'],
          rows: [
            [
              '`true` (default)',
              'Built-in zero-dependency formatter for HTML, unminified JS, and CSS',
            ],
            ['`false`', 'Skip output formatting for maximum build speed'],
            [
              '`(code, parser) => string | Promise<string>`',
              "Custom formatter callback (`parser` is `'html' | 'css' | 'js'`)",
            ],
          ],
        },
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { format as oxfmt } from 'oxfmt'
import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [
    vueStatic({
      format: async (code, parser) => {
        const { code: formatted } = await oxfmt(\`output.\${parser}\`, code, {
          semi: false,
          singleQuote: true,
        })
        return formatted
      },
    }),
  ],
})`,
        },
      },
    ],
  },
]
