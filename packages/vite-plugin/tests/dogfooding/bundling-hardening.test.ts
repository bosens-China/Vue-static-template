import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { substituteRouteParams } from '../../src/assets/paths-loader.js'
import {
  assertNoExternalCompileOnlyMacroImports,
  collectDeduplicatedLocalModules,
} from '../../src/assets/post-process.js'
import vueStatic from '../../src/index.js'
import { isPageStructureFile, isTrackedDevFile, scanPages } from '../../src/pages.js'
import { normalizeFsPath } from '../../src/path-utils.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(cleanup)

describe('batch JS collision disambiguation, route/static validation, Windows paths, and macro guards', () => {
  it('disambiguates batch JS filenames with -2.js when colliding with a static page or another route-group batch', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Batch JS Collision</title></head><body></body></html>`,
      'src/pages/docs-slug.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(10)
function incStatic() { n.value++ }
</script>
<template><button @click="incStatic">Static {{ n }}</button></template>
`,
      'src/pages/docs/[slug].paths.json': JSON.stringify([
        { params: { slug: 'a' }, props: { label: 'Doc A' } },
        { params: { slug: 'b' }, props: { label: 'Doc B' } },
      ]),
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { label } = defineProps<{ label: string }>()
const c = ref(0)
function incDocsBatch() { c.value++ }
</script>
<template><button @click="incDocsBatch">{{ label }} {{ c }}</button></template>
`,
      'src/pages/(marketing)/[slug].paths.json': JSON.stringify([
        { params: { slug: 'm1' } },
        { params: { slug: 'm2' } },
      ]),
      'src/pages/(marketing)/[slug].vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const m = ref(1)
function incMarketing() { m.value++ }
</script>
<template><button @click="incMarketing">M {{ m }}</button></template>
`,
      'src/pages/(shop)/[slug].paths.json': JSON.stringify([
        { params: { slug: 's1' } },
        { params: { slug: 's2' } },
      ]),
      'src/pages/(shop)/[slug].vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const s = ref(2)
function incShop() { s.value++ }
</script>
<template><button @click="incShop">S {{ s }}</button></template>
`,
    })

    const outDir = createTempDir('vst-batch-js-collide-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external', navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    expect(files).toContain('assets/js/pages/docs-slug.js')
    expect(files).toContain('assets/js/pages/docs-slug-2.js')
    expect(files).toContain('assets/js/pages/slug.js')
    expect(files).toContain('assets/js/pages/slug-2.js')

    expect(read(outDir, 'assets/js/pages/docs-slug.js')).toContain('incStatic')
    expect(read(outDir, 'assets/js/pages/docs-slug-2.js')).toContain('incDocsBatch')
    expect(read(outDir, 'docs-slug.html')).toContain('./assets/js/pages/docs-slug.js')
    expect(read(outDir, 'docs/a.html')).toContain('../assets/js/pages/docs-slug-2.js')
    expect(read(outDir, 'docs/b.html')).toContain('../assets/js/pages/docs-slug-2.js')

    const groupScripts = [
      read(outDir, 'assets/js/pages/slug.js'),
      read(outDir, 'assets/js/pages/slug-2.js'),
    ].join('\n')
    expect(groupScripts).toContain('incMarketing')
    expect(groupScripts).toContain('incShop')
    assertValidStaticLinks(files, (rel) => read(outDir, rel))
  })

  it('rejects [...slug].vue, malformed brackets, [?#], and empty/./.. sub-segments, and detects route-vs-static collisions', async () => {
    const catchAllRoot = createTempProject({
      'src/pages/docs/[...slug].vue': `<template><main>Catch all</main></template>`,
    })
    await expect(scanPages(catchAllRoot)).rejects.toThrow(/\[\.\.\.slug\]/)

    expect(() =>
      substituteRouteParams(['docs', '[...slug]'], { slug: 'a' }, 'docs/[...slug].vue'),
    ).toThrow(/\[\.\.\.slug\]/)
    expect(() =>
      substituteRouteParams(['docs', '[unclosed'], { unclosed: 'a' }, 'docs/[unclosed.vue'),
    ).toThrow(/\[unclosed/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'foo?bar=1' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'foo#sec' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a//b' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a/./b' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a/../b' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: '[nested]' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(
      substituteRouteParams(['docs', '[slug]'], { slug: 'guide/intro' }, 'docs/[slug].vue'),
    ).toEqual(['docs', 'guide/intro'])

    // Static `files` entry colliding with a .vue route's htmlFileName
    const collideFilesRoot = createTempProject({
      'index.html': `<!doctype html><html><head><title>Collide</title></head><body></body></html>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
    })
    await expect(
      build({
        root: collideFilesRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ files: { 'about.html': '<h1>Conflict</h1>' } })],
      }),
    ).rejects.toThrow(/about\.html/)

    // Static endpoint `about.html.ts` colliding with `about.vue`
    const collideEndpointRoot = createTempProject({
      'index.html': `<!doctype html><html><head><title>Collide</title></head><body></body></html>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
      'src/pages/about.html.ts': `export default () => '<h1>Endpoint Conflict</h1>'\n`,
    })
    await expect(
      build({
        root: collideEndpointRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/about\.html/)
  })

  it('normalizes Windows drive-letter casing via normalizeFsPath and guards @vue-static-template/core/browser compile-only macros', () => {
    expect(normalizeFsPath('C:\\Workspace\\Proj\\src\\App.vue')).toBe(
      'c:/Workspace/Proj/src/App.vue',
    )
    expect(normalizeFsPath('D:/Repo/src/index.ts')).toBe('d:/Repo/src/index.ts')
    expect(normalizeFsPath('/posix/workspace/src/index.ts')).toBe('/posix/workspace/src/index.ts')

    if (process.platform === 'win32') {
      expect(isPageStructureFile('C:\\Proj\\src\\pages\\about.vue', 'c:/Proj/src/pages')).toBe(true)
      expect(
        isTrackedDevFile('c:/Proj/src/components/Card.vue', 'C:\\Proj', 'C:\\Proj\\src\\pages', [
          {
            route: {
              entryFile: 'C:\\Proj\\src\\pages\\index.vue',
              htmlFileName: 'index.html',
              pagePrefix: 'index',
              routePath: '/',
              layouts: [],
            },
            result: { usedFiles: ['C:\\Proj\\src\\components\\Card.vue'] },
          },
        ]),
      ).toBe(true)
    }

    // Deduplicate local composable modules across C:\... vs c:/... drive-letter casing
    const dedup = collectDeduplicatedLocalModules([
      {
        route: {
          entryFile: 'a.vue',
          htmlFileName: 'a.html',
          pagePrefix: 'a',
          routePath: '/a',
          layouts: [],
        },
        result: {
          html: '',
          styles: [],
          scripts: [{ fileName: 'assets/js/pages/a.js', code: `import '../composables/use-x.js'` }],
          localModules: [
            {
              fileName: 'assets/js/composables/use-x.js',
              sourcePath: 'C:\\Proj\\src\\composables\\useX.ts',
            },
          ],
          npmImports: [],
          usedFiles: [],
        },
      },
      {
        route: {
          entryFile: 'b.vue',
          htmlFileName: 'b.html',
          pagePrefix: 'b',
          routePath: '/b',
          layouts: [],
        },
        result: {
          html: '',
          styles: [],
          scripts: [{ fileName: 'assets/js/pages/b.js', code: `import '../composables/use-x.js'` }],
          localModules: [
            {
              fileName: 'assets/js/composables/use-x.js',
              sourcePath: 'c:/Proj/src/composables/useX.ts',
            },
          ],
          npmImports: [],
          usedFiles: [],
        },
      },
    ])
    expect(Array.from(dedup.localModuleByFile.keys())).toEqual(['assets/js/composables/use-x.js'])
    expect(dedup.localModuleNameByPath.get('c:/Proj/src/composables/useX.ts')).toBe(
      'assets/js/composables/use-x',
    )

    expect(() =>
      assertNoExternalCompileOnlyMacroImports(
        `import { useId } from '@vue-static-template/core/browser'\nexport const x = useId()\n`,
        '/proj/src/utils/bad.ts',
        '/proj',
      ),
    ).toThrow(/Compile-time macro `useId` cannot be imported in non-\.vue module/)
  })
})
