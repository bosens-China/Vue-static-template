import { VERSION } from '../version.js'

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

/** Single-command gate: `check` (also writes `.vue-static/routes.d.ts`) runs before `typecheck`. */
function buildVerifyScript(pm: PackageManager): string {
  return ['check', 'typecheck', 'lint', 'build'].map((s) => formatRunScript(pm, s)).join(' && ')
}

export function buildPackageJson(ctx: SharedTemplateContext): string {
  const devDependencies: Record<string, string> = {
    oxlint: '^1.99.0',
    typescript: '^7.1.2',
    vite: '^8.4.4',
    'vite-plugin-vue-static': `^${VERSION}`,
  }

  if (ctx.template === 'blog') {
    devDependencies['@vue-static-template/markdown'] = `^${VERSION}`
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
          typecheck: 'vue-static typecheck',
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
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "esModuleInterop": true
  },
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
    'public/favicon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0f172a" />
  <path d="M14 17L32 48L50 17H41L32 33L23 17Z" fill="#10b981" />
</svg>
`,
    'AGENTS.md': `# ${ctx.packageName} — Vue Static Template Guardrails

This project uses **Vue Static Template** (compile-time zero-VDOM Vue 3 SSG on Vite 8).

## Single-Way SFC Rules

- Script block: only \`<script setup lang="ts">\` (pure static components may omit it). No bare \`<script>\`, Options API, JSX, or TSX.
- Style block: modern native \`<style>\` and \`<style scoped>\` only. No SCSS or Less.
- Imports: import \`ref\`, \`shallowRef\`, \`computed\`, \`watch\`, \`watchEffect\`, \`onWatcherCleanup\`, \`effect\`, \`nextTick\`, \`isRef\`, \`unref\`, \`toValue\`, \`useTemplateRef\`, \`useId\`, \`usePage\`, \`href\`, \`definePageMeta\`, \`defineAsyncComponent\`, \`hydrateOnVisible\`, \`hydrateOnIdle\`, \`hydrateOnInteraction\`, and \`hydrateOnMediaQuery\` from \`'vite-plugin-vue-static'\` (never runtime imports from \`'vue'\`; \`import type\` from \`'vue'\` is fine).
- Events: bind named functions (\`@click="increment"\` or \`@click="select(item.id)"\`). No inline assignments or arrow functions.
- Props / Emits / Slots: use Vue 3.5 type-based destructuring with \`defineProps<T>()\`, \`defineEmits<T>()\`, and \`defineSlots<T>()\`.
- No \`reactive()\`, lifecycle hooks (\`onMounted\`, etc.), or Vue built-in components (\`<Transition>\`, \`<KeepAlive>\`, \`<Teleport>\`).

## Canonical Style

- Props: \`const { title, count = 0 } = defineProps<{ title: string; count?: number }>()\` (or a named \`Props\` interface passed as \`defineProps<Props>()\`), destructured with defaults. No runtime-object \`defineProps({ ... })\`.
- Internal links: always \`:href="href('/route')"\`; never hand-concatenate paths or base prefixes.
- Current page: \`const page = usePage()\` for \`page.route\`, \`page.frontmatter\` and \`page.rootPrefix\`.
- Reactive state: one declaration per \`const\` (\`const count = ref(0)\`); reach for \`shallowRef()\` only when you replace large objects as a whole.
- Composables returning \`ref\`/\`computed\` are named \`useXxx\`.

## Routing & Metadata

- Use \`definePaths()\` from \`'vite-plugin-vue-static'\` in \`[param].paths.ts\` files for batch dynamic routes.
- Keep \`.vue-static/**/*.d.ts\` included in \`tsconfig.json\` so generated route types are checked by \`tsc\`.
- Prefer \`definePageMeta({ title, description })\` with build-time static values only.
- Static endpoints such as \`src/pages/search-index.json.ts\` run at build time and return JSON strings for on-demand \`fetch()\`.
- Keep build-time Node.js data helpers (such as \`getPages()\`) in dedicated \`.ts\` modules under \`src/data/\` rather than importing them inside browser utility modules.
- If you add \`llms.txt\` via \`vueStatic({ files })\`, keep it driven by the same data modules as your pages.

## Workflow: dev / verify / build

\`\`\`bash
${devCmd}      # develop with HMR
${verifyCmd}   # check (routes + SFC rules + links) -> typecheck -> lint -> build
${buildCmd}    # produce the static site in dist/
\`\`\`

Always run \`verify\` before finishing changes. \`check\` runs first for SFC template rules and links (add \`--watch\` / \`-w\` for continuous checking, \`--timings\` for phase durations); \`typecheck\` (\`vue-static typecheck\`) checks both \`.ts\` and \`.vue\` files via \`tsc\`; \`lint\` runs Oxlint on JS/TS/SFC scripts.
`,
    'package.json': buildPackageJson(ctx),
  }
}
