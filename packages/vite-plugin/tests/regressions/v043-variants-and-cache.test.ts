import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { createSiteCompileSession } from '../../src/assets/helpers/site-session.js'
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
      plugins: [vueStatic()],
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
})
