import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, createCompiler } from '../src/index.js'
import { createNodeResolverWithCaches, type NodeResolverCaches } from '../src/resolver.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-composables-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node composables support', () => {
  it('emits transpiled composables/*.js with bare reactivity imports and modulepreload links', async () => {
    const rootDir = createFixture({
      'src/composables/useToggle.ts': `import { ref } from '@vue-static-template/node'

export function useToggle(initial = false) {
  const active = ref(initial)
  function toggle(): void {
    active.value = !active.value
  }
  return { active, toggle }
}
`,
      'src/pages/panel.vue': `<script setup lang="ts">
import { useToggle } from '../composables/useToggle'

const { active, toggle } = useToggle(false)
</script>
<template>
  <button type="button" @click="toggle">{{ active ? 'ON' : 'OFF' }}</button>
</template>
`,
    })

    const result = await compileFile('src/pages/panel.vue', {
      rootDir,
      template: true,
      pagePrefix: 'panel',
    })

    expect(result.npmImports).toContain('@vue-static-template/core/reactivity')
    const composableJs = result.files['assets/js/composables/use-toggle.js']
    const pageJs = result.files['assets/js/pages/panel.js']
    expect(composableJs).toBeDefined()
    expect(composableJs).toContain("from '@vue-static-template/core/reactivity'")
    expect(composableJs).not.toContain(': void')
    expect(pageJs).toContain("from '@vue-static-template/core/reactivity'")
    expect(pageJs).toContain('../composables/use-toggle.js')
    expect(result.html).toContain(
      '<link rel="modulepreload" href="./assets/js/composables/use-toggle.js"',
    )
  })

  it('recursively transpiles nested composable imports and rewrites bare npm imports inside composables', async () => {
    const rootDir = createFixture({
      'src/composables/useStorage.ts': `import { ref } from '@vue-static-template/node'

export function useStorage(key: string) {
  return ref(key)
}
`,
      'src/composables/useDebouncedStore.ts': `import { debounce } from 'lodash-es'
import { useStorage } from './useStorage'

export function useDebouncedStore(key: string) {
  const val = useStorage(key)
  const set = debounce((next: string) => {
    val.value = next
  }, 50)
  return { val, set }
}
`,
      'src/pages/store.vue': `<script setup lang="ts">
import { useDebouncedStore } from '../composables/useDebouncedStore'

const { val, set } = useDebouncedStore('k')
function update() {
  set('next')
}
</script>
<template>
  <button type="button" @click="update">{{ val }}</button>
</template>
`,
    })

    const res = await compileFile('src/pages/store.vue', {
      rootDir,
      template: true,
      pagePrefix: 'store',
      resolveImport: (spec) => `https://esm.sh/${spec}`,
    })

    expect(res.npmImports).toContain('@vue-static-template/core/reactivity')
    expect(res.npmImports).toContain('lodash-es')
    expect(res.files['assets/js/composables/use-debounced-store.js']).toContain(
      "from 'https://esm.sh/lodash-es'",
    )
    expect(res.files['assets/js/composables/use-debounced-store.js']).toContain(
      "from './use-storage.js'",
    )
    expect(res.files['assets/js/composables/use-storage.js']).toContain(
      "from 'https://esm.sh/@vue-static-template/core/reactivity'",
    )
    expect(res.html).toContain('assets/js/composables/use-storage.js')
  })

  it('reuses resolver, compiledUrls, and localModules caches across createCompiler() calls and resets on clearCache()', async () => {
    const evalKey = `__vst_shared_eval_${Date.now()}_${Math.random().toString(36).slice(2)}`
    const rootDir = createFixture({
      'src/data/shared.ts': `const g = globalThis as Record<string, number>
g[${JSON.stringify(evalKey)}] = (g[${JSON.stringify(evalKey)}] ?? 0) + 1
export const sharedLabel = 'v1'
`,
      'src/data/data-a.ts': `import { sharedLabel } from './shared'
export const title = 'A-' + sharedLabel
`,
      'src/data/data-b.ts': `import { sharedLabel } from './shared'
export const title = 'B-' + sharedLabel
`,
      'src/composables/useToggle.ts': `import { ref } from '@vue-static-template/node'
export function useToggle(initial = false) {
  const active = ref<boolean>(initial)
  function toggle(): void { active.value = !active.value }
  return { active, toggle }
}
`,
      'src/pages/a.vue': `<script setup lang="ts">
import { title } from '../data/data-a'
import { useToggle } from '../composables/useToggle'
const { active, toggle } = useToggle(false)
</script>
<template><button type="button" @click="toggle">{{ title }}:{{ active }}</button></template>
`,
      'src/pages/b.vue': `<script setup lang="ts">
import { title } from '../data/data-b'
import { useToggle } from '../composables/useToggle'
const { active, toggle } = useToggle(true)
</script>
<template><button type="button" @click="toggle">{{ title }}:{{ active }}</button></template>
`,
    })

    const caches: NodeResolverCaches = {
      files: new Map(),
      resolvers: new Map(),
    }
    const r1 = createNodeResolverWithCaches(
      { rootDir, alias: { '@': './src', '#d': './src/data' } },
      caches,
    )
    const r2 = createNodeResolverWithCaches(
      { rootDir, alias: { '#d': './src/data', '@': './src' } },
      caches,
    )
    const r3 = createNodeResolverWithCaches({ rootDir, alias: { '@': './other' } }, caches)
    expect(r1).toBe(r2)
    expect(r1).not.toBe(r3)

    const compiler = createCompiler({ rootDir, template: true })
    try {
      const resA = await compiler.compile('src/pages/a.vue', { pagePrefix: 'a' })
      const resB = await compiler.compile('src/pages/b.vue', { pagePrefix: 'b' })
      expect(resA.html).toContain('A-v1')
      expect(resB.html).toContain('B-v1')
      expect(resA.files['assets/js/composables/use-toggle.js']).toBe(
        resB.files['assets/js/composables/use-toggle.js'],
      )
      // shared.ts was compiled and evaluated in Node ESM only ONCE across data-a.ts and data-b.ts
      expect((globalThis as Record<string, number>)[evalKey]).toBe(1)

      // Editing disk files and clearing cache reloads fresh data and composables
      fs.writeFileSync(
        path.join(rootDir, 'src/data/shared.ts'),
        `const g = globalThis as Record<string, number>
g[${JSON.stringify(evalKey)}] = (g[${JSON.stringify(evalKey)}] ?? 0) + 1
export const sharedLabel = 'v2'
`,
        'utf-8',
      )
      fs.writeFileSync(
        path.join(rootDir, 'src/composables/useToggle.ts'),
        `import { ref } from '@vue-static-template/node'
export function useToggle(initial = false) {
  const active = ref<boolean>(initial)
  function toggle(): void { active.value = !active.value; /* updated */ }
  return { active, toggle }
}
`,
        'utf-8',
      )
      compiler.clearCache()

      const resA2 = await compiler.compile('src/pages/a.vue', { pagePrefix: 'a' })
      expect(resA2.html).toContain('A-v2')
      expect(resA2.files['assets/js/composables/use-toggle.js']).toContain('updated')
      expect((globalThis as Record<string, number>)[evalKey]).toBe(2)
    } finally {
      delete (globalThis as Record<string, number | undefined>)[evalKey]
    }
  })

  it('rejects compile-time-only macro imports (useId/useTemplateRef/definePageMeta) in external .ts modules while allowing type-only imports', async () => {
    const rootDir = createFixture({
      'src/composables/useBadMacro.ts': `import { ref, useId } from '@vue-static-template/node'
export function useBadMacro() {
  const id = useId()
  return { count: ref(0), id }
}
`,
      'src/composables/useGoodType.ts': `import { ref, type TemplateRef } from '@vue-static-template/node'
export function useGoodType(_el?: TemplateRef<HTMLElement | null>) {
  const active = ref(false)
  function toggle(): void { active.value = !active.value }
  return { active, toggle }
}
`,
      'src/pages/bad.vue': `<script setup lang="ts">
import { useBadMacro } from '../composables/useBadMacro'
const { count } = useBadMacro()
</script>
<template><p>{{ count }}</p></template>
`,
      'src/pages/good.vue': `<script setup lang="ts">
import { useGoodType } from '../composables/useGoodType'
const { active, toggle } = useGoodType()
</script>
<template><button type="button" @click="toggle">{{ active }}</button></template>
`,
    })

    const compiler = createCompiler({ rootDir })
    await expect(compiler.compile('src/pages/bad.vue')).rejects.toThrow(
      /EXTERNAL_COMPILE_ONLY_MACRO/,
    )
    // Repeated call with compiler cache still rejects cleanly
    await expect(compiler.compile('src/pages/bad.vue')).rejects.toThrow(
      /only be used inside `\.vue` `<script setup lang="ts">`/,
    )

    const goodRes = await compiler.compile('src/pages/good.vue')
    expect(goodRes.files['assets/js/composables/use-good-type.js']).toBeDefined()

    let caught: unknown
    try {
      await compiler.compile('src/pages/bad.vue')
    } catch (err) {
      caught = err
    }
    const diag = (caught as { diagnostic: { line?: number; column?: number; frame?: string } })
      .diagnostic
    expect(diag.line).toBe(1)
    expect(diag.column).toBe(28)
    expect(diag.frame).toContain('import { ref, useId } from "@vue-static-template/node"')
  })

  it('forwards resolveAssetUrl in NodeCompileOptions without reusing the default unhooked cached resolver', async () => {
    const rootDir = createFixture({
      'src/assets/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      'src/pages/hero.vue': `<script setup lang="ts">
import logoUrl from '../assets/logo.svg'
</script>
<template><img :src="logoUrl" alt="Logo" /></template>
`,
    })

    const compiler = createCompiler({ rootDir })
    const defaultRes = await compiler.compile('src/pages/hero.vue')
    expect(defaultRes.html).toContain('data:image/svg+xml;base64,')

    const customRes = await compiler.compile('src/pages/hero.vue', {
      resolveAssetUrl: (filePath) => `https://cdn.example.com/${path.basename(filePath)}`,
    })
    expect(customRes.html).toContain('src="https://cdn.example.com/logo.svg"')

    const directRes = await compileFile('src/pages/hero.vue', {
      rootDir,
      resolveAssetUrl: (filePath) => `/static/${path.basename(filePath)}`,
    })
    expect(directRes.html).toContain('src="/static/logo.svg"')
  })

  it('isolates .ts static data caches per resolveAssetUrl and preserves usedLocalRewrite on repeated runtime errors', async () => {
    const rootDir = createFixture({
      'src/assets/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      'src/data/brand.ts': `import logo from '../assets/logo.svg'
export const brandLogo = logo
`,
      'src/pages/brand.vue': `<script setup lang="ts">
import { brandLogo } from '../data/brand'
</script>
<template><img :src="brandLogo" alt="Brand" /></template>
`,
      'src/data/dep.ts': `export const prefix = 'boom'
`,
      'src/data/throwing.ts': `import { prefix } from './dep'
throw new Error(prefix + '-from-rewritten-ts')
export const unused = 1
`,
      'src/pages/broken.vue': `<script setup lang="ts">
import { unused } from '../data/throwing'
</script>
<template><p>{{ unused }}</p></template>
`,
    })

    const compiler = createCompiler({ rootDir })

    const defaultRes = await compiler.compile('src/pages/brand.vue')
    expect(defaultRes.html).toContain('data:image/svg+xml;base64,')

    const cdnRes = await compiler.compile('src/pages/brand.vue', {
      resolveAssetUrl: (fp) => `https://cdn.example.com/${path.basename(fp)}`,
    })
    expect(cdnRes.html).toContain('src="https://cdn.example.com/logo.svg"')

    const defaultAgain = await compiler.compile('src/pages/brand.vue')
    expect(defaultAgain.html).toContain('data:image/svg+xml;base64,')

    // Repeated compile of a rewritten .ts module that throws must preserve usedLocalRewrite
    // and rethrow the original runtime error rather than falling back to raw file:// import
    await expect(compiler.compile('src/pages/broken.vue')).rejects.toThrow('boom-from-rewritten-ts')
    await expect(compiler.compile('src/pages/broken.vue')).rejects.toThrow('boom-from-rewritten-ts')
  })
})
