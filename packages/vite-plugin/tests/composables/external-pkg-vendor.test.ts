import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createStaticDataResolver } from '../../src/resolver.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(cleanup)

describe('external library SFC helpers & symlinked packages vendor routing (H2)', () => {
  it('allows own-package subpath resolution inside node_modules SFCs while keeping cross-package JS external', () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'host-app', type: 'module' }),
      'node_modules/@demo/ui/package.json': JSON.stringify({
        name: '@demo/ui',
        type: 'module',
        exports: {
          './UiIcon.vue': './src/UiIcon.vue',
          './utils/icons': './dist/utils/icons.js',
        },
      }),
      'node_modules/@demo/ui/src/UiIcon.vue': '<template><svg /></template>\n',
      'node_modules/@demo/ui/dist/utils/icons.js': 'export const ICONS = { star: "<svg/>" }\n',
      'src/pages/index.vue': '<template><main /></template>\n',
    })

    const resolver = createStaticDataResolver({ root })
    const iconSfc = fs.realpathSync(path.join(root, 'node_modules/@demo/ui/src/UiIcon.vue'))
    const iconsJs = fs.realpathSync(path.join(root, 'node_modules/@demo/ui/dist/utils/icons.js'))
    const appPage = path.join(root, 'src/pages/index.vue')

    // Own-package import from inside @demo/ui resolves for compile-time static data folding
    expect(resolver.resolveImport('@demo/ui/utils/icons', iconSfc)).toBe(iconsJs)
    // Cross-package bare JS import from host app stays external (null)
    expect(resolver.resolveImport('@demo/ui/utils/icons', appPage)).toBeNull()
  })

  it('routes runtime helpers from both direct node_modules and symlinked file: packages into hashed, minified assets/js/vendor/', async () => {
    const extPkgDir = createTempDir('vst-ext-ui-pkg-')
    fs.writeFileSync(
      path.join(extPkgDir, 'package.json'),
      JSON.stringify({
        name: '@demo/linked-ui',
        type: 'module',
        exports: { './Menu.vue': './src/Menu.vue' },
      }),
    )
    fs.mkdirSync(path.join(extPkgDir, 'src'), { recursive: true })
    fs.mkdirSync(path.join(extPkgDir, 'dist/utils'), { recursive: true })
    fs.writeFileSync(
      path.join(extPkgDir, 'dist/utils/menu-helper.js'),
      `export function formatMenuAction(label) {\n  // verbose comment that minification strips\n  return 'menu:' + label;\n}\n`,
    )
    fs.writeFileSync(
      path.join(extPkgDir, 'src/Menu.vue'),
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { formatMenuAction } from '../dist/utils/menu-helper.js'
const current = ref('idle')
function pick() {
  current.value = formatMenuAction('open')
}
</script>
<template><button type="button" @click="pick">{{ current }}</button></template>
`,
    )

    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'consumer-site', type: 'module' }),
      'index.html': `<!doctype html><html><head><title>Vendor Routing</title></head><body></body></html>`,
      'node_modules/@demo/direct-ui/package.json': JSON.stringify({
        name: '@demo/direct-ui',
        type: 'module',
        exports: {
          './Tip.vue': './src/Tip.vue',
          './Icon.vue': './src/Icon.vue',
          './utils/icons': './dist/utils/icons.js',
        },
      }),
      'node_modules/@demo/direct-ui/dist/utils/icons.js':
        'export function getDirectIcon(name) { return "<svg data-icon=\\"" + name + "\\"></svg>" }\n',
      'node_modules/@demo/direct-ui/src/Icon.vue': `<script setup lang="ts">
import { getDirectIcon } from '@demo/direct-ui/utils/icons'
const { name } = defineProps<{ name: string }>()
const svg = getDirectIcon(name)
</script>
<template><span class="direct-icon" v-html="svg"></span></template>
`,
      'node_modules/@demo/direct-ui/dist/utils/tip-helper.js': `export function showTipHelper(msg) {\n  // comment stripped in vendor\n  return 'tip:' + msg;\n}\n`,
      'node_modules/@demo/direct-ui/src/Tip.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { showTipHelper } from '../dist/utils/tip-helper.js'
const text = ref('ready')
function trigger() {
  text.value = showTipHelper('go')
}
</script>
<template><button type="button" @click="trigger">{{ text }}</button></template>
`,
      'src/utils/local-helper.ts': `export function localFormat(v: string): string { return '[' + v + ']' }\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LinkedMenu from '@demo/linked-ui/Menu.vue'
import DirectTip from '@demo/direct-ui/Tip.vue'
import DirectIcon from '@demo/direct-ui/Icon.vue'
import { localFormat } from '../utils/local-helper'

const status = ref('init')
function runLocal() {
  status.value = localFormat('ok')
}
</script>
<template>
  <main>
    <DirectIcon name="bolt" />
    <LinkedMenu />
    <DirectTip />
    <button type="button" @click="runLocal">{{ status }}</button>
  </main>
</template>
`,
    })

    const linkType = process.platform === 'win32' ? 'junction' : 'dir'
    fs.symlinkSync(extPkgDir, path.join(root, 'node_modules/@demo/linked-ui'), linkType)

    const outDir = createTempDir('vst-ext-vendor-dist-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ navigation: false, hash: 'external' })],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    // Compile-time own-package subpath import folds to static HTML with 0 B JS
    expect(read(outDir, 'index.html')).toContain('<svg data-icon="bolt"></svg>')
    expect(files.some((f) => f.includes('icons'))).toBe(false)
    expect(files).not.toContain('assets/js/components/icon.js')

    // Project-local utility remains unhashed under assets/js/utils/
    expect(files).toContain('assets/js/utils/local-helper.js')
    // External package helpers NEVER leak into assets/js/utils/ or assets/js/composables/
    expect(files).not.toContain('assets/js/utils/menu-helper.js')
    expect(files).not.toContain('assets/js/utils/tip-helper.js')

    const linkedVendor = files.find((f) =>
      /^assets\/js\/vendor\/@demo\/linked-ui\/menu-helper-[\w-]+\.js$/.test(f),
    )
    const directVendor = files.find((f) =>
      /^assets\/js\/vendor\/@demo\/direct-ui\/tip-helper-[\w-]+\.js$/.test(f),
    )
    expect(linkedVendor).toBeDefined()
    expect(directVendor).toBeDefined()

    // Both vendor chunks are Oxc-minified (comments stripped)
    expect(read(outDir, linkedVendor!)).not.toContain('verbose comment')
    expect(read(outDir, directVendor!)).not.toContain('comment stripped')
  })
})
