import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { markdown } from '../../../markdown/src/index.js'
import { checkSite } from '../../src/cli/check.js'
import { resolveTscScript } from '../../src/cli/typecheck-tsc.js'

const tempDirs: string[] = []
const pluginRoot = path.resolve(import.meta.dirname, '../..')
const repoRoot = path.resolve(pluginRoot, '../..')
const coreRoot = path.resolve(pluginRoot, '../core')
const tscScript = resolveTscScript(repoRoot)
const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
  tempDirs.push(dir)
  return dir
}

function createProject(
  files: Record<string, string>,
  compilerOptionsExtra: Record<string, unknown> = {},
): string {
  const dir = makeTempDir('vst-cm-reg-')
  fs.mkdirSync(path.join(dir, 'node_modules/@vue-static-template'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'node_modules/@vue'), { recursive: true })

  fs.symlinkSync(pluginRoot, path.join(dir, 'node_modules/vite-plugin-vue-static'), symlinkType)
  fs.symlinkSync(coreRoot, path.join(dir, 'node_modules/@vue-static-template/core'), symlinkType)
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
    JSON.stringify({ name: 'tmp-cm-reg', type: 'module' }, null, 2),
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
          ...compilerOptionsExtra,
        },
        contentMappers: [{ package: 'vite-plugin-vue-static' }],
        include: ['src/**/*.ts', 'src/**/*.d.ts', 'src/**/*.vue', '.vue-static/**/*.d.ts'],
      },
      null,
      2,
    ),
  )
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'src/env.d.ts'),
    `/// <reference types="vite-plugin-vue-static/client" />\n`,
  )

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
    { cwd, encoding: 'utf-8', timeout: 25_000 },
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

describe('Content Mapper regressions (routes.d.ts, external libs, multi-target paths)', () => {
  it('preserves existing Markdown .vue-static/routes.d.ts across consecutive tsc runs', async () => {
    const dir = createProject({
      'index.html': '<!doctype html><html><head><title>Blog</title></head><body></body></html>',
      'src/pages/blog/welcome.md': `---\ntitle: Welcome\n---\n\n# Welcome\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const postUrl = href('/blog/welcome')
</script>
<template><a :href="postUrl">Welcome</a></template>
`,
    })

    const checkRes = await checkSite({
      root: dir,
      configFile: false,
      full: true,
      pluginOptions: { extensions: [markdown()] },
    })
    expect(checkRes.ok).toBe(true)

    const routesDts = path.join(dir, '.vue-static/routes.d.ts')
    expect(fs.existsSync(routesDts)).toBe(true)
    const before = fs.readFileSync(routesDts, 'utf-8')
    expect(before).toContain('"/blog/welcome"')

    const run1 = runNativeTsc(dir)
    expect(run1.output).toBe('')
    expect(run1.status).toBe(0)
    expect(fs.readFileSync(routesDts, 'utf-8')).toBe(before)

    const run2 = runNativeTsc(dir)
    expect(run2.output).toBe('')
    expect(run2.status).toBe(0)
    expect(fs.readFileSync(routesDts, 'utf-8')).toBe(before)
  }, 30_000)

  it('recognizes .md pages on cold-start without .vue-static/routes.d.ts and accepts multiple .vue files', () => {
    const dir = createProject({
      'src/pages/blog/welcome.md': `# Welcome\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const postUrl = href('/blog/welcome')
const aboutUrl = href('/about')
</script>
<template><a :href="postUrl">Post</a><a :href="aboutUrl">About</a></template>
`,
      'src/pages/about.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const homeUrl = href('/')
</script>
<template><a :href="homeUrl">Home</a></template>
`,
    })

    expect(fs.existsSync(path.join(dir, '.vue-static/routes.d.ts'))).toBe(false)
    const res = runNativeTsc(dir)
    expect(res.output).toBe('')
    expect(res.status).toBe(0)
    expect(fs.existsSync(path.join(dir, '.vue-static/routes.d.ts'))).toBe(false)
  }, 30_000)

  it('typechecks pnpm-isolated external .vue library depending only on @vue-static-template/core without TS2307', () => {
    // Store lives outside app root so vite-plugin-vue-static is NOT in its ancestor node_modules.
    const storeRoot = makeTempDir('vst-pnpm-store-')
    const acmePkgDir = path.join(storeRoot, '@acme+ui@1.0.0/node_modules/@acme/ui')
    const storeNodeModules = path.join(storeRoot, '@acme+ui@1.0.0/node_modules')
    fs.mkdirSync(path.join(acmePkgDir, 'src'), { recursive: true })
    fs.mkdirSync(path.join(storeNodeModules, '@vue-static-template'), { recursive: true })
    fs.symlinkSync(coreRoot, path.join(storeNodeModules, '@vue-static-template/core'), symlinkType)
    fs.writeFileSync(
      path.join(acmePkgDir, 'package.json'),
      JSON.stringify(
        {
          name: '@acme/ui',
          version: '1.0.0',
          type: 'module',
          exports: { './AcmeButton.vue': './src/AcmeButton.vue' },
        },
        null,
        2,
      ),
    )
    fs.writeFileSync(
      path.join(acmePkgDir, 'src/AcmeButton.vue'),
      `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
defineProps<{ label: string; count?: number }>()
const active = ref(false)
</script>
<template><button :data-active="active">{{ label }}</button></template>
`,
    )

    const validApp = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import AcmeButton from '@acme/ui/AcmeButton.vue'
</script>
<template><AcmeButton label="Save" :count="2" /></template>
`,
    })
    fs.mkdirSync(path.join(validApp, 'node_modules/@acme'), { recursive: true })
    fs.symlinkSync(acmePkgDir, path.join(validApp, 'node_modules/@acme/ui'), symlinkType)

    const okRes = runNativeTsc(validApp)
    expect(okRes.output).toBe('')
    expect(okRes.status).toBe(0)

    const badApp = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import AcmeButton from '@acme/ui/AcmeButton.vue'
</script>
<template><AcmeButton label="Save" :count="'bad'" /></template>
`,
    })
    fs.mkdirSync(path.join(badApp, 'node_modules/@acme'), { recursive: true })
    fs.symlinkSync(acmePkgDir, path.join(badApp, 'node_modules/@acme/ui'), symlinkType)

    const badRes = runNativeTsc(badApp)
    expect(badRes.status).not.toBe(0)
    expect(badRes.output).not.toContain('TS2307')
    expect(badRes.output).toMatch(/src[\\/]pages[\\/]index\.vue\(4,\d+\): error TS2322:/)
  }, 30_000)

  it('treats out-of-root workspace symlink .vue library as declarationOnly', () => {
    const workspacePkg = makeTempDir('vst-workspace-ui-')
    fs.mkdirSync(path.join(workspacePkg, 'src'), { recursive: true })
    fs.mkdirSync(path.join(workspacePkg, 'node_modules/@vue-static-template'), { recursive: true })
    fs.symlinkSync(
      coreRoot,
      path.join(workspacePkg, 'node_modules/@vue-static-template/core'),
      symlinkType,
    )
    fs.writeFileSync(
      path.join(workspacePkg, 'package.json'),
      JSON.stringify(
        {
          name: '@workspace/ui',
          version: '1.0.0',
          type: 'module',
          exports: { './Card.vue': './src/Card.vue' },
        },
        null,
        2,
      ),
    )
    // Intentionally include an internal template typo to verify declarationOnly skips template body.
    fs.writeFileSync(
      path.join(workspacePkg, 'src/Card.vue'),
      `<script setup lang="ts">
defineProps<{ title: string }>()
const internal = { ok: true }
</script>
<template><section>{{ title }} {{ internal.nonExistentInternalField }}</section></template>
`,
    )

    const app = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import Card from '@workspace/ui/Card.vue'
</script>
<template><Card title="Hello" /></template>
`,
    })
    fs.mkdirSync(path.join(app, 'node_modules/@workspace'), { recursive: true })
    fs.symlinkSync(workspacePkg, path.join(app, 'node_modules/@workspace/ui'), symlinkType)

    const res = runNativeTsc(app)
    expect(res.output).toBe('')
    expect(res.status).toBe(0)
  }, 30_000)

  it('resolves multi-entry fallback targets in tsconfig compilerOptions.paths', () => {
    const dir = createProject(
      {
        'fallback/card-props.ts': `export interface CardProps { heading: string; count: number }\n`,
        'src/components/Card.vue': `<script setup lang="ts">
import type { CardProps } from '@/card-props'
defineProps<CardProps>()
</script>
<template><article>{{ heading }} ({{ count }})</article></template>
`,
        'src/pages/index.vue': `<script setup lang="ts">
import Card from '../components/Card.vue'
</script>
<template><Card heading="Hi" :count="'oops'" /></template>
`,
      },
      {
        paths: {
          '@/*': ['./src/*', './fallback/*'],
        },
      },
    )

    const res = runNativeTsc(dir)
    expect(res.status).not.toBe(0)
    expect(res.output).toMatch(/src[\\/]pages[\\/]index\.vue\(4,\d+\): error TS2322:/)
    expect(res.output).toContain("Type 'string' is not assignable to type 'number'")
  }, 30_000)
})
