import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { createSiteCompileSession } from '../../src/assets/helpers/site-session.js'
import { loadDevVendorModule, resolvePluginModuleId } from '../../src/assets/vendor.js'
import { normalizeFsPath } from '../../src/path-utils.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

function sha256(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex')
}

describe('V043-01 & V043-03: cross-page pre-hashed variant dedup and session caching', () => {
  it('merges same-byte pre-hashed single-page component variants back to base name without cascading wrapper splits or breaking path-disambiguated names', async () => {
    const dir = createTempProject({
      'index.html': `<!doctype html><html><head><title>Variants</title></head><body><div id="app"></div></body></html>`,
      'src/components/LuDrawer.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { showFooter = false } = defineProps<{ showFooter?: boolean }>()
const open = ref(false)
function toggle() {
  open.value = !open.value
}
function confirm() {
  open.value = false
}
</script>
<template>
  <div class="drawer">
    <button type="button" @click="toggle">{{ open ? 'Close' : 'Open' }}</button>
    <footer v-if="showFooter"><button type="button" @click="confirm">OK</button></footer>
  </div>
</template>`,
      'src/components/ThemeCustomizerDrawer.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuDrawer from './LuDrawer.vue'
const accent = ref('blue')
function switchAccent() {
  accent.value = accent.value === 'blue' ? 'green' : 'blue'
}
</script>
<template>
  <aside>
    <button type="button" @click="switchAccent">{{ accent }}</button>
    <LuDrawer :show-footer="false" />
  </aside>
</template>`,
      'src/components/a/Basic.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(1)
function inc() { count.value++ }
</script><template><button class="a-btn" @click="inc">{{ count }}</button></template>
<style scoped>.a-btn { color: red; }</style>`,
      'src/components/b/Basic.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(2)
function inc() { count.value++ }
</script><template><button class="b-btn" @click="inc">{{ count }}</button></template>
<style scoped>.b-btn { color: blue; }</style>`,
      // Page 1 uses only ThemeCustomizerDrawer (which uses showFooter=false LuDrawer)
      'src/pages/index.vue': `<script setup lang="ts">
import ThemeCustomizerDrawer from '../components/ThemeCustomizerDrawer.vue'
import BasicA from '../components/a/Basic.vue'
</script>
<template><main><ThemeCustomizerDrawer /><BasicA /></main></template>`,
      // Page 2 mounts showFooter=true LuDrawer FIRST (taking lu-drawer.js locally),
      // then ThemeCustomizerDrawer (whose showFooter=false LuDrawer gets pre-hashed lu-drawer-<hash>.js locally!)
      'src/pages/drawer.vue': `<script setup lang="ts">
import LuDrawer from '../components/LuDrawer.vue'
import ThemeCustomizerDrawer from '../components/ThemeCustomizerDrawer.vue'
import BasicB from '../components/b/Basic.vue'
</script>
<template>
  <main>
    <LuDrawer :show-footer="true" />
    <ThemeCustomizerDrawer />
    <BasicB />
  </main>
</template>`,
    })

    await build({
      root: dir,
      logLevel: 'silent',
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const compJsDir = path.join(dir, 'dist/assets/js/components')
    const jsFiles = fs.readdirSync(compJsDir).filter((f) => f.endsWith('.js'))

    // No two emitted component JS files may have identical SHA-256 content
    const hashToFiles = new Map<string, string[]>()
    for (const file of jsFiles) {
      const hash = sha256(fs.readFileSync(path.join(compJsDir, file), 'utf-8'))
      const list = hashToFiles.get(hash) ?? []
      list.push(file)
      hashToFiles.set(hash, list)
    }
    for (const [hash, matched] of hashToFiles) {
      expect(
        matched,
        `Duplicate component JS bytes (${hash.slice(0, 8)}): ${matched.join(', ')}`,
      ).toHaveLength(1)
    }

    // LuDrawer has exactly 2 distinct sequential variants (showFooter=false & showFooter=true),
    // and ThemeCustomizerDrawer MUST NOT cascade-split into two copies!
    const drawerFiles = jsFiles.filter((f) => f.startsWith('lu-drawer')).sort()
    const themeDrawerFiles = jsFiles.filter((f) => f.startsWith('theme-customizer-drawer'))
    expect(drawerFiles).toEqual(['lu-drawer-2.js', 'lu-drawer.js'])
    expect(themeDrawerFiles).toEqual(['theme-customizer-drawer.js'])

    // Cross-directory same-basename components (V041-02) keep distinct readable path-derived identities
    expect(jsFiles).toContain('a-basic.js')
    expect(jsFiles).toContain('b-basic.js')
  })

  it('SiteCompileSession caches resolver and clears compileCache + resolver on resetForBuild and invalidateDev', () => {
    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })

    let factoryCalls = 0
    const makeResolver = () => {
      factoryCalls += 1
      return {
        resolveImport: () => null,
        readFile: () => '',
        loadStaticData: async () => ({}),
      }
    }

    const r1 = session.getResolver(makeResolver)
    const r2 = session.getResolver(makeResolver)
    expect(r1).toBe(r2)
    expect(factoryCalls).toBe(1)

    session.resetForBuild()
    const r3 = session.getResolver(makeResolver)
    expect(r3).not.toBe(r1)
    expect(factoryCalls).toBe(2)

    session.invalidateDev()
    const r4 = session.getResolver(makeResolver)
    expect(r4).not.toBe(r3)
    expect(factoryCalls).toBe(3)
  })

  it('extracts keyed v-for reconcile helper into a single shared vendor/dom chunk without pulling reactivity runtime or triggering LARGE_INLINE_DATA', async () => {
    const dir = createTempProject({
      'index.html': `<!doctype html><html><head><title>Keyed</title></head><body><div id="app"></div></body></html>`,
      'src/components/LuPager.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { showTotal = false } = defineProps<{ showTotal?: boolean }>()
const pages = ref(3)
function more() {
  pages.value++
}
</script>
<template>
  <nav>
    <span v-if="showTotal">total</span>
    <ul><li v-for="n in pages" :key="n">{{ n }}</li></ul>
    <button type="button" @click="more">+</button>
  </nav>
</template>`,
      'src/components/LuList.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const rows = ref([{ id: 'a', label: 'Alpha' }])
function add() {
  rows.value.push({ id: 'b', label: 'Beta' })
}
</script>
<template>
  <section>
    <ul><li v-for="r in rows" :key="r.id">{{ r.label }}</li></ul>
    <button type="button" @click="add">add</button>
  </section>
</template>`,
      'src/pages/pager.vue': `<script setup lang="ts">
import LuPager from '../components/LuPager.vue'
</script>
<template><main><LuPager :show-total="false" /><LuPager :show-total="true" /></main></template>`,
      'src/pages/list.vue': `<script setup lang="ts">
import LuList from '../components/LuList.vue'
</script>
<template><main><LuList /></main></template>`,
      'src/pages/static.vue': `<template><main><h1>Zero JS</h1></main></template>`,
    })

    const warnings: string[] = []
    const infos: string[] = []
    const noop = () => {}
    const logger: Logger = {
      hasWarned: false,
      info: (m) => {
        infos.push(m)
      },
      warn: (m) => {
        logger.hasWarned = true
        warnings.push(m)
      },
      warnOnce: (m) => {
        logger.hasWarned = true
        warnings.push(m)
      },
      error: noop,
      clearScreen: noop,
      hasErrorLogged: () => false,
    }

    await build({
      root: dir,
      configFile: false,
      logLevel: 'info',
      customLogger: logger,
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external', reportStatic: true, strictStatic: ['static.html'] })],
    })

    const vendorDir = path.join(dir, 'dist/assets/js/vendor')
    const vendorFiles = fs.readdirSync(vendorDir).filter((f) => f.endsWith('.js'))
    const domChunks = vendorFiles.filter((f) => /^dom-[^/]+\.js$/.test(f))
    expect(domChunks).toHaveLength(1)
    const domChunkCode = fs.readFileSync(path.join(vendorDir, domChunks[0]!), 'utf-8')
    expect(Buffer.byteLength(domChunkCode, 'utf-8')).toBeLessThan(3600)

    const compDir = path.join(dir, 'dist/assets/js/components')
    for (const f of fs.readdirSync(compDir).filter((x) => x.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(compDir, f), 'utf-8')
      expect(code).not.toContain('function __reconcileKeyed')
      expect(code).toContain(domChunks[0]!)
    }

    expect(warnings.some((w) => w.includes('Large client-side inline data'))).toBe(false)
    const reportMsg = infos.find((m) => m.includes('Page client-JS attribution:')) ?? ''
    expect(reportMsg).toContain('pager.html (route "/pager"')
    expect(reportMsg).toContain('zero shared runtime')
    expect(reportMsg).toContain('keyed `v-for` runtime')
    expect(reportMsg).toContain('static.html (route "/static"): 0 B JS')

    const staticHtml = fs.readFileSync(path.join(dir, 'dist/static.html'), 'utf-8')
    expect(staticHtml).not.toContain(domChunks[0]!)

    // Dev vendor loader & module resolver redirect @vue-static-template/core/dom cleanly
    expect(loadDevVendorModule('@vue-static-template/core/dom.js', [])).toBe(
      'export * from "@vue-static-template/core/dom"\n',
    )
    const knownVendor = new Map<string, string>()
    const resolvedDom = await resolvePluginModuleId({
      id: '@vue-static-template/core/dom',
      importer: '\0vue-static:assets/js/components/lu-pager.js',
      command: 'serve',
      root: dir,
      devPrefix: '/__vue-static/',
      virtualPrefix: '\0vue-static:',
      cachedPages: [],
      knownVendorByPath: knownVendor,
      resolveExternal: async () => null,
    })
    expect(resolvedDom).toContain('dom.js')
    expect(knownVendor.get(normalizeFsPath(resolvedDom!))).toBe('dom')
  }, 30_000)

  it('extracts shared __toClass / __toStyle helpers into vendor/dom only when 2+ modules need them', async () => {
    const multiDir = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/components/BoxA.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const active = ref(false)
function toggle() { active.value = !active.value }
</script>
<template><button :class="{ on: active }" :style="{ opacity: active ? 1 : 0.5 }" @click="toggle">A</button></template>`,
      'src/components/BoxB.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const active = ref(false)
function toggle() { active.value = !active.value }
</script>
<template><button :class="['btn', { active }]" :style="{ color: active ? 'red' : 'blue' }" @click="toggle">B</button></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import BoxA from '../components/BoxA.vue'
import BoxB from '../components/BoxB.vue'
</script>
<template><main><BoxA /><BoxB /></main></template>`,
    })

    await build({
      root: multiDir,
      configFile: false,
      logLevel: 'silent',
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const vendorDir = path.join(multiDir, 'dist/assets/js/vendor')
    const domChunks = fs.readdirSync(vendorDir).filter((f) => /^dom-[^/]+\.js$/.test(f))
    expect(domChunks).toHaveLength(1)
    const boxA = fs.readFileSync(path.join(multiDir, 'dist/assets/js/components/box-a.js'), 'utf-8')
    const boxB = fs.readFileSync(path.join(multiDir, 'dist/assets/js/components/box-b.js'), 'utf-8')
    expect(boxA).not.toContain('function __toClass')
    expect(boxA).not.toContain('function __toStyle')
    expect(boxB).not.toContain('function __toClass')
    expect(boxB).not.toContain('function __toStyle')
    expect(boxA).toContain(domChunks[0]!)
    expect(boxB).toContain(domChunks[0]!)

    // Single-component usage keeps __toClass inline without emitting a separate vendor/dom chunk
    const singleDir = createTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const on = ref(false)
function toggle() { on.value = !on.value }
</script>
<template><button :class="{ on }" @click="toggle">Single</button></template>`,
    })
    await build({
      root: singleDir,
      configFile: false,
      logLevel: 'silent',
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })
    const singleVendorDir = path.join(singleDir, 'dist/assets/js/vendor')
    const singleDomChunks = fs.existsSync(singleVendorDir)
      ? fs.readdirSync(singleVendorDir).filter((f) => /^dom-[^/]+\.js$/.test(f))
      : []
    expect(singleDomChunks).toHaveLength(0)
    const singlePage = fs.readFileSync(
      path.join(singleDir, 'dist/assets/js/pages/index.js'),
      'utf-8',
    )
    expect(singlePage).toContain('function __toClass')
  }, 30_000)
})
