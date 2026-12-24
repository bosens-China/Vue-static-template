import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { checkSite, type CheckSiteResult } from '../../../src/cli/check.js'
import { vueStatic } from '../../../src/index.js'
import type { ContentExtension } from '../../../src/types.js'
import { createTempTracker } from '../../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, cleanup } = createTempTracker()
const cliBin = path.resolve(import.meta.dirname, '../../../dist/cli.js')
const pluginEntryUrl = pathToFileURL(
  path.resolve(import.meta.dirname, '../../../dist/index.js'),
).href

afterEach(cleanup)

describe('vue-static check CLI and checkSite()', () => {
  it('collects multiple SFC, external macro, missing .paths, and route conflict errors in fast mode without writing dist/', async () => {
    const root = createTempProject({
      'vite.config.ts': `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
export default defineConfig({ plugins: [vueStatic()] })`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vue'
const n = ref(0)
</script>
<template><button @click="n++">{{ n }}</button></template>`,
      'src/pages/about.vue': `<script setup lang="ts">
onMounted(() => {})
</script>
<template><p>About</p></template>`,
      'src/pages/(marketing)/about.vue': `<template><p>Duplicate About</p></template>`,
      'src/pages/blog/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><h1>{{ title }}</h1></template>`,
      'src/utils/bad.ts': `import { useId } from 'vite-plugin-vue-static'
export const id = useId()`,
    })

    const res = await checkSite({
      root,
      configFile: false,
      pluginOptions: {},
    })

    expect(res.ok).toBe(false)
    expect(res.mode).toBe('fast')
    const codes = new Set(res.diagnostics.map((d) => d.code))
    expect(codes.has('UNSUPPORTED_VUE_IMPORT')).toBe(true)
    expect(codes.has('NO_LIFECYCLE_HOOK')).toBe(true)
    expect(codes.has('ROUTE_CONFLICT')).toBe(true)
    expect(codes.has('MISSING_PATHS_FILE')).toBe(true)
    expect(codes.has('EXTERNAL_COMPILE_ONLY_MACRO')).toBe(true)
    expect(fs.existsSync(path.join(root, 'dist'))).toBe(false)
  })

  it('catches missing batch props, strictStatic violations, broken links, and missing assets in full mode without writing dist/', async () => {
    const root = createTempProject({
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function add() { count.value++ }
</script>
<template>
  <button @click="add">{{ count }}</button>
  <a href="./missing-page.html">Broken</a>
  <a href="./posts/hello.html">Valid</a>
  <img src="./missing-pic.png" alt="missing" />
</template>`,
      'src/pages/posts/[slug].vue': `<script setup lang="ts">
const { title, author } = defineProps<{ title: string; author: string }>()
</script>
<template><h1>{{ title }}</h1><p>{{ author }}</p></template>`,
      'src/pages/posts/[slug].paths.json': JSON.stringify([
        { params: { slug: 'hello' }, props: { title: 'Hello' } },
      ]),
    })

    const res = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        strictProps: true,
        strictStatic: ['index.html'],
      },
    })

    expect(res.ok).toBe(false)
    expect(res.mode).toBe('full')
    const codes = new Set(res.diagnostics.map((d) => d.code))
    expect(codes.has('MISSING_REQUIRED_PROP')).toBe(true)
    expect(codes.has('STRICT_STATIC_VIOLATION')).toBe(true)
    expect(codes.has('BROKEN_STATIC_LINK')).toBe(true)
    expect(codes.has('MISSING_STATIC_ASSET')).toBe(true)
    expect(fs.existsSync(path.join(root, 'dist'))).toBe(false)
  })

  it('passes cleanly and outputs pure JSON via CLI binary', async () => {
    const root = createTempProject({
      'vite.config.mjs': `import { vueStatic } from ${JSON.stringify(pluginEntryUrl)}\nexport default { plugins: [vueStatic()] }\n`,
      'public/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      'src/pages/index.vue': `<template>
  <main>
    <img src="./logo.svg" alt="logo" />
    <a href="./about.html">About</a>
  </main>
</template>`,
      'src/pages/about.vue': `<template><main><a href="./index.html">Home</a></main></template>`,
    })

    const res = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { strictStatic: true, strictProps: true },
    })
    expect(res.ok).toBe(true)
    expect(res.errorCount).toBe(0)
    expect(fs.existsSync(path.join(root, 'dist'))).toBe(false)

    // Verify CLI binary JSON output & exit code 0
    expect(fs.existsSync(cliBin)).toBe(true)
    const { stdout } = await execFileAsync(process.execPath, [
      cliBin,
      'check',
      '--root',
      root,
      '--full',
      '--format',
      'json',
    ])
    const parsed = JSON.parse(stdout) as CheckSiteResult
    expect(parsed.ok).toBe(true)
    expect(parsed.mode).toBe('full')
    expect(parsed.routesChecked).toBe(2)

    // Confirm vueStatic plugin exposes getOptions API
    const plugin = vueStatic({ strictStatic: true })
    expect((plugin.api as { getOptions: () => unknown }).getOptions()).toEqual({
      strictStatic: true,
    })
  })

  it('continues checking unrelated routes in full mode when a content page has INVALID_FRONTMATTER', async () => {
    const mdExt: ContentExtension = {
      name: 'mock-md',
      extensions: ['.md'],
      inspectPage({ filePath, source }) {
        if (source.includes('INVALID_FM')) {
          throw new VueStaticCompileError({
            code: 'INVALID_FRONTMATTER',
            file: filePath,
            message: 'Missing required frontmatter field "title".',
          })
        }
        return { frontmatter: { title: 'Valid' } }
      },
      transformPage({ source }) {
        return { html: `<article>${source}</article>` }
      },
    }

    const root = createTempProject({
      'src/components/MultiRootCounter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script>
<template><button @click="inc">{{ n }}</button><span>extra root</span></template>`,
      'src/pages/blog/bad-fm.md': `---\nINVALID_FM: true\n---\nBroken post`,
      'src/pages/index.vue': `<template><main><a href="./blog/bad-fm.html">Post</a></main></template>`,
      'src/pages/bad-multiroot.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import MultiRootCounter from '../components/MultiRootCounter.vue'
const show = ref(true)
function toggle() { show.value = !show.value }
</script>
<template>
  <button @click="toggle">Toggle</button>
  <MultiRootCounter v-if="show" />
</template>`,
      'src/pages/bad-strict-static.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>`,
    })

    const res = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        extensions: [mdExt],
        strictStatic: ['bad-strict-static.html'],
      },
    })

    expect(res.ok).toBe(false)
    const codes = res.diagnostics.map((d) => d.code)
    expect(codes.filter((c) => c === 'INVALID_FRONTMATTER')).toHaveLength(1)
    expect(codes).toContain('NO_COMPONENT_IN_DYNAMIC_BLOCK')
    expect(codes).toContain('STRICT_STATIC_VIOLATION')
    // Broken page's URL stays registered so links to it don't trigger spurious BROKEN_STATIC_LINK.
    expect(codes).not.toContain('BROKEN_STATIC_LINK')
  })
})
