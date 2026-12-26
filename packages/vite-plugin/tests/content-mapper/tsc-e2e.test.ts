import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'
import { resolveTscScript } from '../helpers.js'

const tempDirs: string[] = []
const pluginRoot = path.resolve(import.meta.dirname, '../..')
const repoRoot = path.resolve(pluginRoot, '../..')
const tscScript = resolveTscScript(repoRoot)

function createMapperTestProject(
  files: Record<string, string>,
  options: { includeEnvDts?: boolean } = {},
): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-tsc-cm-e2e-'))
  tempDirs.push(dir)

  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.mkdirSync(path.join(dir, 'node_modules/@vue-static-template'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'node_modules/@vue'), { recursive: true })

  fs.symlinkSync(pluginRoot, path.join(dir, 'node_modules/vite-plugin-vue-static'), symlinkType)
  fs.symlinkSync(
    path.resolve(pluginRoot, '../core'),
    path.join(dir, 'node_modules/@vue-static-template/core'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(repoRoot, 'node_modules/typescript'),
    path.join(dir, 'node_modules/typescript'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(pluginRoot, 'node_modules/@vue/reactivity'),
    path.join(dir, 'node_modules/@vue/reactivity'),
    symlinkType,
  )

  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'tmp-content-mapper-e2e', type: 'module' }, null, 2),
  )
  fs.writeFileSync(
    path.join(dir, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2023',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2023', 'DOM', 'DOM.Iterable'],
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        contentMappers: [{ package: 'vite-plugin-vue-static' }],
        include: ['src/**/*.ts', 'src/**/*.d.ts', 'src/**/*.vue', '.vue-static/**/*.d.ts'],
      },
      null,
      2,
    ),
  )
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
  if (options.includeEnvDts !== false) {
    fs.writeFileSync(
      path.join(dir, 'src/env.d.ts'),
      `/// <reference types="vite-plugin-vue-static/client" />\n`,
    )
  }

  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
  }

  return dir
}

function runNativeTsc(cwd: string): { status: number | null; output: string } {
  if (!tscScript) throw new Error('Unable to locate typescript/bin/tsc in workspace')
  const res = spawnSync(
    process.execPath,
    [tscScript, '--noEmit', '--runExternalCode', '--pretty', 'false'],
    {
      cwd,
      encoding: 'utf-8',
      timeout: 25_000,
    },
  )
  return {
    status: res.status,
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('TypeScript 7.1 Content Mapper E2E (native tsc --noEmit --runExternalCode)', () => {
  it('reports exact .vue file, line, column, and TS2551 for template typo', () => {
    const dir = createMapperTestProject({
      'src/pages/index.vue': `<script setup lang="ts">
const user = { name: 'Ada', age: 36 }
</script>
<template>
  <p>{{ user.agee }}</p>
</template>
`,
    })

    const { status, output } = runNativeTsc(dir)
    expect(status).not.toBe(0)
    // Line 5: `  <p>{{ user.agee }}</p>` -> `agee` starts at column 14
    expect(output).toMatch(/src[\\/]pages[\\/]index\.vue\(5,14\): error TS2551:/)
    expect(output).toContain("Property 'agee' does not exist")
  }, 30_000)

  it('reports exact .vue file and TS2322 for component prop type mismatch', () => {
    const dir = createMapperTestProject({
      'src/components/Child.vue': `<script setup lang="ts">
defineProps<{ count: number }>()
</script>
<template><span>{{ count }}</span></template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import Child from '../components/Child.vue'
</script>
<template>
  <Child :count="'bad'" />
</template>
`,
    })

    const { status, output } = runNativeTsc(dir)
    expect(status).not.toBe(0)
    expect(output).toMatch(/src[\\/]pages[\\/]index\.vue\(5,\d+\): error TS2322:/)
    expect(output).toContain("Type 'string' is not assignable to type 'number'")
  }, 30_000)

  it('provides accurate component signature types when plain .ts files import a .vue component', () => {
    const dir = createMapperTestProject({
      'src/components/Badge.vue': `<script setup lang="ts">
defineProps<{ label: string; count: number }>()
</script>
<template><span>{{ label }}: {{ count }}</span></template>
`,
      'src/check-valid.ts': `import Badge from './components/Badge.vue'
export const ok = Badge({ label: 'ok', count: 3 })
`,
      'src/check-invalid.ts': `import Badge from './components/Badge.vue'
export const bad = Badge({ label: 'oops', count: 'not-a-number' })
`,
    })

    const { status, output } = runNativeTsc(dir)
    expect(status).not.toBe(0)
    expect(output).not.toContain('check-valid.ts')
    expect(output).toMatch(/src[\\/]check-invalid\.ts\(2,\d+\): error TS2322:/)
  }, 30_000)

  it('typechecks external node_modules .vue component props cleanly (valid passes, invalid triggers TS2322)', () => {
    const externalComp = `<script setup lang="ts">
defineProps<{ variant: 'primary' | 'ghost'; size?: number }>()
</script>
<template><button :data-variant="variant"><slot /></button></template>
`
    const externalPkgJson = JSON.stringify(
      {
        name: 'mock-zero-vdom-ui',
        version: '1.0.0',
        type: 'module',
        exports: {
          './Button.vue': './src/Button.vue',
        },
      },
      null,
      2,
    )

    const validDir = createMapperTestProject({
      'node_modules/mock-zero-vdom-ui/package.json': externalPkgJson,
      'node_modules/mock-zero-vdom-ui/src/Button.vue': externalComp,
      'src/pages/index.vue': `<script setup lang="ts">
import UiButton from 'mock-zero-vdom-ui/Button.vue'
</script>
<template>
  <UiButton variant="primary" :size="2">Go</UiButton>
</template>
`,
    })
    const validRes = runNativeTsc(validDir)
    expect(validRes.output).toBe('')
    expect(validRes.status).toBe(0)

    const invalidDir = createMapperTestProject({
      'node_modules/mock-zero-vdom-ui/package.json': externalPkgJson,
      'node_modules/mock-zero-vdom-ui/src/Button.vue': externalComp,
      'src/pages/index.vue': `<script setup lang="ts">
import UiButton from 'mock-zero-vdom-ui/Button.vue'
</script>
<template>
  <UiButton variant="danger" :size="'lg'">Go</UiButton>
</template>
`,
    })
    const invalidRes = runNativeTsc(invalidDir)
    expect(invalidRes.status).not.toBe(0)
    expect(invalidRes.output).toMatch(/src[\\/]pages[\\/]index\.vue\(5,\d+\): error TS2322:/)
  }, 30_000)

  it('passes exit code 0 on a valid project using href() with .vue-static/routes.d.ts', () => {
    const dir = createMapperTestProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const aboutUrl = href('/about')
const postUrl = href('/blog/[slug]', { slug: 'hello-world' })
</script>
<template>
  <a :href="aboutUrl">About</a>
  <a :href="postUrl">Post</a>
</template>
`,
      'src/pages/about.vue': `<template><main>About</main></template>\n`,
      'src/pages/blog/[slug].vue': `<template><article>Post</article></template>\n`,
      '.vue-static/routes.d.ts': `// Auto-generated by vite-plugin-vue-static. Do not edit manually.
export type VueStaticRouteMap = {
  "/": Record<never, never>
  "/about": Record<never, never>
  "/blog/[slug]": { "slug": string | number }
}

declare global {
  interface VueStaticRouteRegistry {
    routes: VueStaticRouteMap
  }
}

export {}
`,
    })

    const { status, output } = runNativeTsc(dir)
    expect(output).toBe('')
    expect(status).toBe(0)
  }, 30_000)

  it('catches unknown href() routes on cold-start Run 1 via in-memory supplemental without writing routes.d.ts', () => {
    const dir = createMapperTestProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const bad = href('/does-not-exist')
</script>
<template><a :href="bad">Bad</a></template>
`,
      'src/pages/about.vue': `<template><main>About</main></template>\n`,
    })

    const routesDts = path.join(dir, '.vue-static/routes.d.ts')
    expect(fs.existsSync(routesDts)).toBe(false)

    // Run 1 cold-start immediately rejects unknown route via TransformResult.supplemental.
    const first = runNativeTsc(dir)
    expect(first.status).not.toBe(0)
    expect(first.output).toMatch(/src[\\/]pages[\\/]index\.vue\(3,\d+\): error TS2345:/)
    expect(fs.existsSync(routesDts)).toBe(false)
  }, 30_000)

  it('maps multi-byte Unicode lines accurately and exposes programmatic tools via ./tools', async () => {
    const dir = createMapperTestProject({
      'src/pages/index.vue': `<script setup lang="ts">
const item = { title: '你好 🚀' }
</script>
<template>
  <p>你好 🚀 {{ item.titlee }}</p>
</template>
`,
    })

    const { status, output } = runNativeTsc(dir)
    expect(status).not.toBe(0)
    expect(output).toMatch(/src[\\/]pages[\\/]index\.vue\(5,\d+\): error TS2551:/)
    expect(output).toContain("Property 'titlee' does not exist")

    const tools = await import('../../src/tools/index.js')
    expect(typeof tools.checkSite).toBe('function')
    expect(typeof tools.inspectSite).toBe('function')
    expect('typecheckSite' in tools).toBe(false)
  }, 30_000)

  it('typechecks CSS side-effect imports without src/env.d.ts via routes.d.ts and cold-start supplemental (no TS2882)', () => {
    const baseFiles = {
      'src/styles/main.css': 'body { color: #111; }\n',
      'src/pages/index.vue': `<script setup lang="ts">
import '../styles/main.css'
const title = 'No env.d.ts needed'
</script>
<template><h1>{{ title }}</h1></template>
`,
      'src/side-effect.ts': `import './styles/main.css'\nexport const loaded = true\n`,
    }

    // 1. With generated .vue-static/routes.d.ts and NO src/env.d.ts
    const withRoutesDir = createMapperTestProject(
      {
        ...baseFiles,
        '.vue-static/routes.d.ts': generateRoutesDtsContent(['/']),
      },
      { includeEnvDts: false },
    )
    const withRoutesRes = runNativeTsc(withRoutesDir)
    expect(withRoutesRes.output).toBe('')
    expect(withRoutesRes.status).toBe(0)

    // 2. Cold-start (NO .vue-static/routes.d.ts and NO src/env.d.ts) via in-memory supplemental
    const coldStartDir = createMapperTestProject(baseFiles, { includeEnvDts: false })
    const coldStartRes = runNativeTsc(coldStartDir)
    expect(coldStartRes.output).toBe('')
    expect(coldStartRes.status).toBe(0)

    // 3. Coexistence with vite/client reference
    const viteClientDir = createMapperTestProject(
      {
        ...baseFiles,
        'src/vite-env.d.ts': `/// <reference types="vite/client" />\n`,
        '.vue-static/routes.d.ts': generateRoutesDtsContent(['/']),
      },
      { includeEnvDts: false },
    )
    const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
    fs.symlinkSync(
      path.resolve(pluginRoot, 'node_modules/vite'),
      path.join(viteClientDir, 'node_modules/vite'),
      symlinkType,
    )
    const viteClientRes = runNativeTsc(viteClientDir)
    expect(viteClientRes.output).toBe('')
    expect(viteClientRes.status).toBe(0)
  }, 30_000)
})
