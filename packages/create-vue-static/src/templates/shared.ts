import templateVersions from '../template-versions.json'

export type TemplateName = 'minimal' | 'blog'
export type PackageManager = 'pnpm' | 'npm' | 'yarn'

export interface SharedTemplateContext {
  packageName: string
  pm: PackageManager
  template: TemplateName
}

/** Formats a package script invocation; `yarn check` is a built-in yarn command, so yarn uses `yarn run`. */
export function formatRunScript(pm: PackageManager, script: string): string {
  return pm === 'pnpm' ? `pnpm ${script}` : `${pm} run ${script}`
}

function formatExecBin(pm: PackageManager, cmd: string): string {
  if (pm === 'pnpm') return `pnpm exec ${cmd}`
  if (pm === 'yarn') return `yarn ${cmd}`
  return `npx ${cmd}`
}

/** Single-command gate: `check` (also writes `.vue-static/routes.d.ts`) runs before `typecheck`. */
function buildVerifyScript(pm: PackageManager): string {
  return ['check', 'typecheck', 'lint', 'build'].map((s) => formatRunScript(pm, s)).join(' && ')
}

export function buildPackageJson(ctx: SharedTemplateContext): string {
  const devDependencies: Record<string, string> = {
    '@vue/reactivity': '^3.5.13',
    oxlint: '^1.99.0',
    typescript: '^7.1.2',
    vite: '^8.4.4',
    'vite-plugin-vue-static': `^${templateVersions.vitePlugin}`,
  }

  if (ctx.template === 'blog') {
    devDependencies['@vue-static-template/markdown'] = `^${templateVersions.markdown}`
  }

  const sortedDevDeps = Object.fromEntries(
    Object.entries(devDependencies).sort(([a], [b]) => a.localeCompare(b)),
  )

  return (
    JSON.stringify(
      {
        name: ctx.packageName,
        version: '0.1.0',
        private: true,
        type: 'module',
        engines: {
          node: '^20.19.0 || >=22.12.0',
        },
        scripts: {
          dev: 'vite',
          build: 'vite build',
          preview: 'vite preview',
          check: 'vue-static check --full',
          lint: 'oxlint .',
          typecheck: 'tsc --noEmit --runExternalCode',
          verify: buildVerifyScript(ctx.pm),
        },
        devDependencies: sortedDevDeps,
      },
      null,
      2,
    ) + '\n'
  )
}

export function buildSharedFiles(ctx: SharedTemplateContext): Record<string, string> {
  const devCmd = formatRunScript(ctx.pm, 'dev')
  const verifyCmd = formatRunScript(ctx.pm, 'verify')
  const buildCmd = formatRunScript(ctx.pm, 'build')
  const checkJsonCmd = formatExecBin(ctx.pm, 'vue-static check --full --format json')
  const inspectJsonCmd = formatExecBin(ctx.pm, 'vue-static inspect --format json')

  return {
    '.gitignore': `node_modules/
dist/
.vue-static/
.DS_Store
*.log
`,
    'tsconfig.json': `{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "esModuleInterop": true
  },
  "contentMappers": [{ "package": "vite-plugin-vue-static" }],
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", ".vue-static/**/*.d.ts"]
}
`,
    '.oxlintrc.json': `{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "vue"],
  "categories": {
    "correctness": "error"
  },
  "env": {
    "builtin": true,
    "browser": true
  },
  "ignorePatterns": ["dist/**", "node_modules/**", ".vue-static/**"],
  "rules": {
    "typescript/no-explicit-any": "error",
    "no-unused-vars": [
      "error",
      {
        "argsIgnorePattern": "^_",
        "varsIgnorePattern": "^_"
      }
    ]
  },
  "overrides": [
    {
      "files": ["src/**/*.{ts,mts,js,mjs}"],
      "jsPlugins": [
        {
          "name": "vue-static",
          "specifier": "vite-plugin-vue-static/oxlint"
        }
      ],
      "rules": {
        "vue-static/no-external-compile-macro": "error"
      }
    }
  ]
}
`,
    'src/env.d.ts': `/// <reference types="vite/client" />
/// <reference types="vite-plugin-vue-static/client" />
`,
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>${ctx.packageName}</title>
  </head>
  <body></body>
</html>
`,
    'public/favicon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="vst-v-outer" x1="11" y1="16" x2="53" y2="52.4" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#10b981" />
      <stop offset="100%" stop-color="#059669" />
    </linearGradient>
  </defs>
  <rect
    x="2"
    y="2"
    width="60"
    height="60"
    rx="14"
    fill="#09090b"
    stroke="#27272a"
    stroke-width="1.5"
  />
  <path d="M11 16H22.5L32 33.8L41.5 16H53L32 52.4L11 16Z" fill="url(#vst-v-outer)" />
  <path d="M24.5 16H39.5L32 30.1L24.5 16Z" fill="#6ee7b7" />
</svg>
`,
    'AGENTS.md': `# ${ctx.packageName} — Vue Static Template Guardrails

This project uses **Vue Static Template** (compile-time zero-VDOM Vue 3 SSG on Vite 8). Pure static pages emit **0 B** of client JavaScript; add interactivity only where needed.

## Task → Recommended API (Daily Core)

| Task | Recommended API | Import From |
| --- | --- | --- |
| Static markup & layout | \`<template>\` + \`<slot />\` | Built-in |
| Page \`<head>\` title & meta | \`definePageMeta({ title, description })\` | \`'vite-plugin-vue-static'\` |
| Current route, frontmatter & \`rootPrefix\` | \`usePage()\` | \`'vite-plugin-vue-static'\` |
| Internal links (base-safe, type-checked) | \`:href="href('/route')"\` | \`'vite-plugin-vue-static'\` |
| Component props (type-based destructuring) | \`defineProps<Props>()\` | Global macro (no import) |
| Component events (type-based) | \`defineEmits<Emits>()\` | Global macro (no import) |
| Local reactive state | \`ref()\` | \`'vite-plugin-vue-static'\` |
| Derived reactive state | \`computed()\` | \`'vite-plugin-vue-static'\` |
| Direct DOM element reference | \`useTemplateRef()\` | \`'vite-plugin-vue-static'\` |
| Vite plugin & site configuration | \`vueStatic()\` | \`'vite-plugin-vue-static'\` |
| Batch dynamic routes (\`[param].paths.ts\`) | \`definePaths()\` | \`'vite-plugin-vue-static'\` |
| Markdown pages & content listing | \`markdown()\` / \`getPages()\` | \`'@vue-static-template/markdown'\` / \`'/content'\` |

Need advanced APIs (\`watch\`, \`watchEffect\`, \`defineAsyncComponent\`, hydration strategies, etc.)? Consult the live reference:
https://bosens-china.github.io/Vue-static-template/llms.txt

## Single-Way SFC & Import Rules

- **Script block**: only \`<script setup lang="ts">\` (pure static components may omit it). No bare \`<script>\`, Options API, JSX, or TSX.
- **Style block**: native \`<style>\` and \`<style scoped>\` only. No SCSS, Less, or CSS \`v-bind()\`.
- **Imports**: import framework runtime helpers and macros from \`'vite-plugin-vue-static'\` — **never** runtime imports from \`'vue'\` (\`import type\` from \`'vue'\` is allowed). Never import compile-only macros (\`usePage\`, \`href\`, \`definePageMeta\`, \`useTemplateRef\`) in external \`.ts\`/\`.js\` modules.
- **Events**: bind named functions (\`@click="increment"\` or \`@click="select(item.id)"\`). No inline assignments or arrow functions.
- **Props & state**: use type-based \`const { title, count = 0 } = defineProps<{ title: string; count?: number }>()\`; declare one \`ref\`/\`computed\` per \`const\`; name reactive composables \`useXxx\`.
- **Forbidden Vue runtime APIs**: no \`reactive()\`, lifecycle hooks (\`onMounted\`, etc.), or Vue built-ins (\`<Transition>\`, \`<KeepAlive>\`, \`<Teleport>\`).
- **Build-time data & types**: keep Node.js data helpers (such as \`getPages()\`) in dedicated \`src/data/*.ts\` modules and keep \`.vue-static/**/*.d.ts\` included in \`tsconfig.json\`.

## Workflow Commands

\`\`\`bash
${devCmd}      # develop with HMR
${verifyCmd}   # final gate: check -> typecheck -> lint -> build
${buildCmd}    # build static site into dist/
\`\`\`

- **Standard Vite toolchain**: \`vue-static check --full\` (SFC rules & links), \`tsc --noEmit --runExternalCode\` (native TS 7.1 Content Mapper for \`.ts\` and \`.vue\`), \`oxlint .\` (JS/TS lint), and \`vite build\`.
- **Debug with structured JSON diagnostics**: \`${checkJsonCmd}\`
- **Investigate unexpected client JS**: \`${inspectJsonCmd}\`
- **Final gate before finishing**: run \`${verifyCmd}\`.
`,
    'package.json': buildPackageJson(ctx),
  }
}
