import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createOptimizeDepsConfig,
  FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE,
  getReactivityRuntimePath,
  resolveReactivityRedirect,
} from '../../src/assets/vendor.js'
import vueStatic from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, createTempDir, cleanup } = createTempTracker()
const REACTIVITY_VENDOR_URL =
  '/__vue-static/assets/js/vendor/@vue-static-template/core/reactivity.js'
const PLUGIN_PKG_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const CORE_PKG_DIR = path.resolve(PLUGIN_PKG_DIR, '../core')
const SYMLINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir'

afterEach(cleanup)

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url)
  expect(res.status, `Expected 200 for ${url}`).toBe(200)
  return res.text()
}

function extractImportSpecifiers(code: string): string[] {
  const specs: string[] = []
  for (const match of code.matchAll(/(?:import|export)\s+[^'"]*?\s+from\s+["']([^"']+)["']/g)) {
    if (match[1]) specs.push(match[1])
  }
  return specs
}

function linkFrameworkPackages(root: string): void {
  const scopeDir = path.join(root, 'node_modules', '@vue-static-template')
  fs.mkdirSync(scopeDir, { recursive: true })
  fs.symlinkSync(CORE_PKG_DIR, path.join(scopeDir, 'core'), SYMLINK_TYPE)
  fs.symlinkSync(
    PLUGIN_PKG_DIR,
    path.join(root, 'node_modules', 'vite-plugin-vue-static'),
    SYMLINK_TYPE,
  )
}

function createSingletonFixture(): { root: string; siblingDir: string } {
  const siblingDir = createTempProject({
    'package.json': JSON.stringify({ name: '@acme/sibling-ui', type: 'module' }, null, 2),
    'src/useSiblingCounter.ts': `import { ref, computed } from 'vite-plugin-vue-static'
export function useSiblingCounter(start = 5) {
  const value = ref(start)
  const label = computed(() => 'sibling:' + value.value)
  return { value, label, step: () => { value.value++ } }
}
`,
  })

  const root = createTempProject({
    'package.json': JSON.stringify({ name: 'singleton-dev-app', type: 'module' }, null, 2),
    'index.html': `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Singleton Reactivity</title></head><body></body></html>
`,
    'node_modules/ext-core-lib/package.json': JSON.stringify({
      name: 'ext-core-lib',
      version: '1.0.0',
      type: 'module',
      main: './index.js',
      exports: { '.': './index.js' },
    }),
    'node_modules/ext-core-lib/index.js': `import { ref, computed, watch } from '@vue-static-template/core/reactivity'
export function useExtCoreCounter(initial = 1) {
  const count = ref(initial)
  const doubled = computed(() => count.value * 2)
  const log = ref([initial])
  watch(count, (next) => {
    log.value = [...log.value, next]
  })
  return { count, doubled, log, inc: () => { count.value++ } }
}
`,
    'node_modules/ext-plugin-lib/package.json': JSON.stringify({
      name: 'ext-plugin-lib',
      version: '1.0.0',
      type: 'module',
      main: './index.js',
      exports: { '.': './index.js' },
    }),
    'node_modules/ext-plugin-lib/index.js': `import { ref, computed, watch } from 'vite-plugin-vue-static'
export function useExtPluginCounter(initial = 2) {
  const count = ref(initial)
  const tripled = computed(() => count.value * 3)
  const log = ref([initial])
  watch(count, (next) => {
    log.value = [...log.value, next]
  })
  return { count, tripled, log, inc: () => { count.value++ } }
}
`,
    'src/components/CoreCounter.vue': `<script setup lang="ts">
import { useExtCoreCounter } from 'ext-core-lib'
const { count, doubled, inc } = useExtCoreCounter(1)
</script>
<template>
  <button class="core-btn" type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
    'src/components/PluginCounter.vue': `<script setup lang="ts">
import { useExtPluginCounter } from 'ext-plugin-lib'
const { count, tripled, inc } = useExtPluginCounter(2)
</script>
<template>
  <button class="plugin-btn" type="button" @click="inc">{{ count }} / {{ tripled }}</button>
</template>
`,
    'src/components/SiblingCounter.vue': `<script setup lang="ts">
import { useSiblingCounter } from '@sibling/useSiblingCounter'
const { label, step } = useSiblingCounter(5)
</script>
<template>
  <button class="sibling-btn" type="button" @click="step">{{ label }}</button>
</template>
`,
    'src/components/LocalWatched.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const n = ref(0)
const tag = ref('n=0')
watch(n, (next) => {
  tag.value = 'n=' + next
})
function bump() {
  n.value++
}
</script>
<template>
  <button class="local-btn" type="button" @click="bump">{{ tag }}</button>
</template>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import CoreCounter from '@/components/CoreCounter.vue'
import PluginCounter from '@/components/PluginCounter.vue'
import SiblingCounter from '@/components/SiblingCounter.vue'
import LocalWatched from '@/components/LocalWatched.vue'
</script>
<template>
  <main>
    <CoreCounter />
    <PluginCounter />
    <SiblingCounter />
    <LocalWatched />
  </main>
</template>
`,
  })

  linkFrameworkPackages(root)
  return { root, siblingDir }
}

describe('reactivity runtime singleton across dev optimizeDeps and production build', () => {
  it('does not hijack vue and redirects framework packages for non-SSR importers outside root', () => {
    const reactivityPath = getReactivityRuntimePath()
    const siblingImporter = path.resolve(
      createTempDir('vst-monorepo-sibling-'),
      'packages/ui/src/useToggle.ts',
    )

    // Never hijack 'vue'
    expect(resolveReactivityRedirect('vue', siblingImporter, false)).toBeNull()
    expect(resolveReactivityRedirect('vue', siblingImporter, true)).toBeNull()
    expect(resolveReactivityRedirect('vue', undefined, false)).toBeNull()

    // Redirect framework packages for browser importers (including monorepo siblings outside root)
    expect(resolveReactivityRedirect('vite-plugin-vue-static', siblingImporter, false)).toBe(
      reactivityPath,
    )
    expect(resolveReactivityRedirect('@vue-static-template/core', siblingImporter, false)).toBe(
      reactivityPath,
    )
    expect(resolveReactivityRedirect('@vue-static-template/node', siblingImporter, false)).toBe(
      reactivityPath,
    )

    // Never redirect SSR imports (e.g. .paths.ts / ModuleRunner)
    expect(resolveReactivityRedirect('vite-plugin-vue-static', siblingImporter, true)).toBeNull()
    expect(resolveReactivityRedirect('@vue-static-template/core', siblingImporter, true)).toBeNull()
    expect(resolveReactivityRedirect('@vue-static-template/node', siblingImporter, true)).toBeNull()

    // Direct reactivity subpaths always resolve to reactivity runtime
    expect(
      resolveReactivityRedirect('@vue-static-template/core/reactivity', siblingImporter, false),
    ).toBe(reactivityPath)
    expect(
      resolveReactivityRedirect('vite-plugin-vue-static/reactivity', siblingImporter, false),
    ).toBe(reactivityPath)

    // optimizeDeps exclude merges cleanly with user config
    const merged = createOptimizeDepsConfig({
      optimizeDeps: { exclude: ['custom-pkg', 'vite-plugin-vue-static'] },
    })
    expect(merged.exclude).toContain('custom-pkg')
    for (const pkg of FRAMEWORK_OPTIMIZE_DEPS_EXCLUDE) {
      expect(merged.exclude).toContain(pkg)
    }
    expect(new Set(merged.exclude).size).toBe(merged.exclude?.length)
  })

  it('shares a single reactivity runtime URL in Vite dev with optimizeDeps enabled and emits 1 reactivity chunk in build', async () => {
    const { root, siblingDir } = createSingletonFixture()
    const aliases = {
      '@': path.join(root, 'src'),
      '@sibling': path.join(siblingDir, 'src'),
    }

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: aliases },
      plugins: [vueStatic({ format: false })],
      server: {
        port: 0,
        host: '127.0.0.1',
        hmr: false,
        fs: { allow: [root, siblingDir, CORE_PKG_DIR, PLUGIN_PKG_DIR] },
      },
    })
    await server.listen()
    try {
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`

      // 1. Load index page and resolve canonical reactivity runtime URL from virtual barrel
      const html = await fetchText(`${origin}/`)
      expect(html).toContain('core-btn')
      expect(html).toContain('plugin-btn')
      expect(html).toContain('sibling-btn')
      expect(html).toContain('local-btn')

      const reactivityBarrelCode = await fetchText(`${origin}${REACTIVITY_VENDOR_URL}`)
      const barrelTargets = extractImportSpecifiers(reactivityBarrelCode)
      expect(barrelTargets).toHaveLength(1)
      const canonicalReactivityUrl = new URL(barrelTargets[0]!, `${origin}${REACTIVITY_VENDOR_URL}`)
        .pathname

      const canonicalRuntimeCode = await fetchText(`${origin}${canonicalReactivityUrl}`)
      let resolvedRuntimeImpl = canonicalRuntimeCode
      if (!resolvedRuntimeImpl.includes('activeSub')) {
        const innerSpecs = extractImportSpecifiers(canonicalRuntimeCode)
        if (innerSpecs.length === 1) {
          const innerUrl = new URL(innerSpecs[0]!, `${origin}${canonicalReactivityUrl}`).href
          resolvedRuntimeImpl = await fetchText(innerUrl)
        }
      }
      expect(resolvedRuntimeImpl).toContain('activeSub')

      // 2. Fetch vendor barrels for both node_modules libraries (triggers Vite optimizeDeps)
      const coreVendorUrl = `${origin}/__vue-static/assets/js/vendor/ext-core-lib.js`
      const pluginVendorUrl = `${origin}/__vue-static/assets/js/vendor/ext-plugin-lib.js`
      const coreVendorCode = await fetchText(coreVendorUrl)
      const pluginVendorCode = await fetchText(pluginVendorUrl)

      const coreDepSpec = extractImportSpecifiers(coreVendorCode)[0]
      const pluginDepSpec = extractImportSpecifiers(pluginVendorCode)[0]
      expect(coreDepSpec).toContain('/.vite/deps/ext-core-lib.js')
      expect(pluginDepSpec).toContain('/.vite/deps/ext-plugin-lib.js')

      const coreDepUrl = new URL(coreDepSpec!, coreVendorUrl).href
      const pluginDepUrl = new URL(pluginDepSpec!, pluginVendorUrl).href
      const coreDepCode = await fetchText(coreDepUrl)
      const pluginDepCode = await fetchText(pluginDepUrl)

      // Neither pre-bundled dep may inline a duplicate reactivity runtime
      expect(coreDepCode).not.toContain('activeSub')
      expect(pluginDepCode).not.toContain('activeSub')

      const coreReactivityPath = new URL(extractImportSpecifiers(coreDepCode)[0]!, coreDepUrl)
        .pathname
      const pluginReactivityPath = new URL(extractImportSpecifiers(pluginDepCode)[0]!, pluginDepUrl)
        .pathname
      expect(coreReactivityPath).toBe(canonicalReactivityUrl)
      expect(pluginReactivityPath).toBe(canonicalReactivityUrl)

      // 3. Monorepo sibling composable outside root resolves to the exact same reactivity runtime URL
      const siblingCompCode = await fetchText(
        `${origin}/__vue-static/assets/js/components/sibling-counter.js`,
      )
      const siblingComposableSpec = extractImportSpecifiers(siblingCompCode).find(
        (spec) => spec.includes('useSiblingCounter') || spec.includes('use-sibling-counter'),
      )
      expect(siblingComposableSpec).toBeTruthy()
      const siblingComposableUrl = new URL(
        siblingComposableSpec!,
        `${origin}/__vue-static/assets/js/components/sibling-counter.js`,
      ).href
      const siblingComposableCode = await fetchText(siblingComposableUrl)
      const siblingReactivityPath = new URL(
        extractImportSpecifiers(siblingComposableCode)[0]!,
        siblingComposableUrl,
      ).pathname
      expect(siblingReactivityPath).toBe(canonicalReactivityUrl)

      // 4. Verify on-disk .vite/deps pre-bundled files exist and contain zero inlined activeSub
      const viteDepsDir = path.join(root, 'node_modules', '.vite', 'deps')
      expect(fs.existsSync(path.join(viteDepsDir, 'ext-core-lib.js'))).toBe(true)
      expect(fs.existsSync(path.join(viteDepsDir, 'ext-plugin-lib.js'))).toBe(true)
      for (const file of fs.readdirSync(viteDepsDir)) {
        if (!file.endsWith('.js')) continue
        const content = fs.readFileSync(path.join(viteDepsDir, file), 'utf-8')
        expect(content, `Pre-bundled ${file} must not inline reactivity runtime`).not.toContain(
          'activeSub',
        )
      }
    } finally {
      await server.close()
    }

    // 5. Verify production build emits exactly 1 reactivity chunk shared by libs, sibling, and local SFC
    const dist = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: aliases },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ format: false, hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    const reactivityChunks = files.filter((f) =>
      /^assets\/js\/vendor\/reactivity-[^/]+\.js$/.test(f),
    )
    expect(reactivityChunks).toHaveLength(1)

    const coreChunk = files.find((f) => /^assets\/js\/vendor\/ext-core-lib-[^/]+\.js$/.test(f))
    const pluginChunk = files.find((f) => /^assets\/js\/vendor\/ext-plugin-lib-[^/]+\.js$/.test(f))
    expect(coreChunk).toBeTruthy()
    expect(pluginChunk).toBeTruthy()

    const reactivityBasename = path.basename(reactivityChunks[0]!)
    expect(fs.readFileSync(path.join(dist, coreChunk!), 'utf-8')).toContain(
      `./${reactivityBasename}`,
    )
    expect(fs.readFileSync(path.join(dist, pluginChunk!), 'utf-8')).toContain(
      `./${reactivityBasename}`,
    )
    expect(
      fs.readFileSync(path.join(dist, 'assets/js/composables/use-sibling-counter.js'), 'utf-8'),
    ).toContain(`../vendor/${reactivityBasename}`)
    expect(
      fs.readFileSync(path.join(dist, 'assets/js/components/local-watched.js'), 'utf-8'),
    ).toContain(`../vendor/${reactivityBasename}`)
  }, 30000)
})
