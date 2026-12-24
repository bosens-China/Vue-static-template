import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolveTscScript } from '../../src/cli/typecheck-tsc.js'
import { createContentMapperController } from '../../src/content-mapper/handler.js'
import type { TransformResult } from '../../src/content-mapper/protocol.js'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'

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

function createProject(files: Record<string, string>): string {
  const dir = makeTempDir('vst-cm-watch-')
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
    JSON.stringify({ name: 'tmp-cm-watch', type: 'module' }, null, 2),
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

describe('Content Mapper cold-start & long-lived watch route registry', () => {
  it('rejects invalid href on cold start without .vue-static/routes.d.ts (TS2345)', () => {
    const dir = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const bad = href('/missing')
</script>
<template><a :href="bad">Missing</a></template>
`,
    })

    expect(fs.existsSync(path.join(dir, '.vue-static/routes.d.ts'))).toBe(false)
    const res = runNativeTsc(dir)
    expect(res.status).not.toBe(0)
    expect(res.output).toMatch(/src[\\/]pages[\\/]index\.vue\(3,\d+\): error TS2345:/)
    expect(res.output).toContain('"/missing"')
    expect(fs.existsSync(path.join(dir, '.vue-static/routes.d.ts'))).toBe(false)
  }, 30_000)

  it('refreshes supplemental routes dynamically and yields immediately to disk .vue-static/routes.d.ts in one session', async () => {
    const dir = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const home = href('/')
</script>
<template><a :href="home">Home</a></template>
`,
    })

    const controller = createContentMapperController()
    await controller.handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'openProject',
      params: {
        configFileName: path.join(dir, 'tsconfig.json'),
        projectHandle: 'p-watch',
        compilerOptions: {},
      },
    })

    // Step 1: Cold start emits VueStaticInferredRouteMap with only "/".
    const t1 = (await controller.handleMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'transform',
      params: {
        fileName: path.join(dir, 'src/pages/index.vue'),
        content: fs.readFileSync(path.join(dir, 'src/pages/index.vue'), 'utf-8'),
        projectHandle: 'p-watch',
      },
    })) as { result: TransformResult }
    const supp1 = t1.result.supplemental?.[0]?.text ?? ''
    expect(supp1).toContain('interface VueStaticInferredRouteMap')
    expect(supp1).toContain('"/"')
    expect(supp1).not.toContain('"/about"')

    // Step 2: Adding a new page is reflected immediately in the same session without restart.
    fs.writeFileSync(
      path.join(dir, 'src/pages/about.vue'),
      '<template><h1>About</h1></template>\n',
      'utf-8',
    )
    const t2 = (await controller.handleMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'transform',
      params: {
        fileName: path.join(dir, 'src/pages/index.vue'),
        content: `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const about = href('/about')
</script>
<template><a :href="about">About</a></template>
`,
        projectHandle: 'p-watch',
      },
    })) as { result: TransformResult }
    const supp2 = t2.result.supplemental?.[0]?.text ?? ''
    expect(supp2).toContain('interface VueStaticInferredRouteMap')
    expect(supp2).toContain('"/"')
    expect(supp2).toContain('"/about"')

    // Step 3: Writing .vue-static/routes.d.ts causes transform() to stop emitting supplemental,
    // and authoritative VueStaticRouteRegistry['routes'] cleanly overrides even stale cached supplemental.
    const routesDir = path.join(dir, '.vue-static')
    fs.mkdirSync(routesDir, { recursive: true })
    fs.writeFileSync(
      path.join(routesDir, 'routes.d.ts'),
      generateRoutesDtsContent(['/', '/about', '/blog/welcome']),
      'utf-8',
    )
    const t3 = (await controller.handleMessage({
      jsonrpc: '2.0',
      id: 4,
      method: 'transform',
      params: {
        fileName: path.join(dir, 'src/pages/index.vue'),
        content: `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const about = href('/about')
const post = href('/blog/welcome')
</script>
<template><a :href="about">About</a><a :href="post">Post</a></template>
`,
        projectHandle: 'p-watch',
      },
    })) as { result: TransformResult }
    expect(t3.result.supplemental).toBeUndefined()

    // Simulate a long-lived TS program that still holds cached cold-start supplemental (`supp1`)
    // alongside freshly written `.vue-static/routes.d.ts`: authoritative `routes` must win with zero TS2717.
    fs.writeFileSync(path.join(dir, 'src/cached-supplemental.ts'), supp1, 'utf-8')
    fs.writeFileSync(
      path.join(dir, 'src/pages/index.vue'),
      `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const about = href('/about')
const post = href('/blog/welcome')
</script>
<template><a :href="about">About</a><a :href="post">Post</a></template>
`,
      'utf-8',
    )
    const okRes = runNativeTsc(dir)
    expect(okRes.output).toBe('')
    expect(okRes.status).toBe(0)
  }, 30_000)

  it('accepts newly added routes and .vue-static/routes.d.ts inside a live tsc --watch session', async () => {
    if (!tscScript) throw new Error('Unable to locate typescript/bin/tsc in workspace')
    const dir = createProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const home = href('/')
</script>
<template><a :href="home">Home</a></template>
`,
    })

    const child = spawn(
      process.execPath,
      [
        tscScript,
        '--watch',
        '--noEmit',
        '--runExternalCode',
        '--pretty',
        'false',
        '--preserveWatchOutput',
      ],
      { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] },
    )

    let output = ''
    const waitForOutput = (fromIndex: number, pattern: RegExp, timeoutMs = 15_000): Promise<void> =>
      new Promise((resolve, reject) => {
        const check = (): void => {
          if (pattern.test(output.slice(fromIndex))) {
            cleanup()
            resolve()
          }
        }
        const onData = (chunk: Buffer): void => {
          output += chunk.toString('utf-8')
          check()
        }
        const timer = setTimeout(() => {
          cleanup()
          reject(new Error(`Timed out waiting for ${pattern}. Output:\n${output}`))
        }, timeoutMs)
        const cleanup = (): void => {
          clearTimeout(timer)
          child.stdout?.off('data', onData)
          child.stderr?.off('data', onData)
        }
        child.stdout?.on('data', onData)
        child.stderr?.on('data', onData)
        check()
      })

    try {
      // Wait for initial cold-start compile (no .vue-static/routes.d.ts).
      await waitForOutput(0, /Found 0 errors\./)
      expect(fs.existsSync(path.join(dir, '.vue-static/routes.d.ts'))).toBe(false)

      // Add a new page, write .vue-static/routes.d.ts, and reference href('/about') without restarting tsc.
      const cursor = output.length
      fs.writeFileSync(
        path.join(dir, 'src/pages/about.vue'),
        '<template><h1>About</h1></template>\n',
        'utf-8',
      )
      fs.mkdirSync(path.join(dir, '.vue-static'), { recursive: true })
      fs.writeFileSync(
        path.join(dir, '.vue-static/routes.d.ts'),
        generateRoutesDtsContent(['/', '/about']),
        'utf-8',
      )
      fs.writeFileSync(
        path.join(dir, 'src/pages/index.vue'),
        `<script setup lang="ts">
import { href } from 'vite-plugin-vue-static'
const about = href('/about')
</script>
<template><a :href="about">About</a></template>
`,
        'utf-8',
      )

      await waitForOutput(cursor, /Found 0 errors\./)
      expect(output.slice(cursor)).not.toContain('TS2345')
      expect(output.slice(cursor)).not.toContain('TS2717')
    } finally {
      child.kill('SIGTERM')
    }
  }, 30_000)
})
