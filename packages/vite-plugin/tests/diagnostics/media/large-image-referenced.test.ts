import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { checkSite } from '../../../src/cli/check.js'
import { vueStatic } from '../../../src/index.js'
import { createTempTracker } from '../../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

const BIG = 600 * 1024
const SMALL = 10 * 1024

function writeBytes(root: string, rel: string, size: number): void {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, Buffer.alloc(size, 9))
}

describe('[LARGE_IMAGE_ASSET] referenced-only src/ scan in checkSite({ full: true })', () => {
  it('reports public/ images and referenced src/ images (ES import, CSS url, @import, index.html) while skipping unreferenced src/ leftovers', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><link rel="stylesheet" href="/src/styles/shell.css" /><title>Refs</title></head><body><div id="app"></div></body></html>`,
      'src/styles/shell.css': `.shell-bg { background: url('../assets/shell-bg.png'); }\n`,
      'src/styles/nested.css': `.nested-bg { background: url('../assets/nested-css.png'); }\n`,
      'src/styles/page.css': `@import './nested.css';\n.page-bg { background: url('../assets/css-used.png'); }\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import '@/styles/page.css'
import importedHero from '@/assets/es-imported.png'
import smallIcon from '@/assets/small.png'
</script>
<template>
  <main class="page-bg">
    <img :src="importedHero" alt="Hero" />
    <img :src="smallIcon" alt="Icon" />
  </main>
</template>`,
    })

    writeBytes(root, 'public/public-banner.jpg', BIG)
    writeBytes(root, 'src/assets/es-imported.png', BIG)
    writeBytes(root, 'src/assets/css-used.png', BIG)
    writeBytes(root, 'src/assets/nested-css.png', BIG)
    writeBytes(root, 'src/assets/shell-bg.png', BIG)
    writeBytes(root, 'src/assets/small.png', SMALL)
    // Unreferenced leftovers under src/ MUST be skipped
    writeBytes(root, 'src/assets/unused-leftover.png', BIG * 2)
    writeBytes(root, 'src/pages/orphan-photo.jpg', BIG * 2)

    const result = await checkSite({ root, configFile: false, full: true })
    const hits = result.diagnostics.filter((d) => d.code === 'LARGE_IMAGE_ASSET')
    expect(hits.map((d) => path.basename(d.file)).sort()).toEqual([
      'css-used.png',
      'es-imported.png',
      'nested-css.png',
      'public-banner.jpg',
      'shell-bg.png',
    ])
    expect(hits.some((d) => d.file.includes('unused-leftover'))).toBe(false)
    expect(hits.some((d) => d.file.includes('orphan-photo'))).toBe(false)
    expect(hits.some((d) => d.file.includes('small.png'))).toBe(false)
  }, 30_000)

  it('tracks src/ images referenced via ?inline imports and local helper modules while skipping unused siblings', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
      'src/utils/media.ts': `import utilPic from '../assets/util-used.png'
export function getPic() { return utilPic }
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import inlineHero from '@/assets/inline-used.png?inline'
import { getPic } from '../utils/media'
const src = ref(inlineHero)
function swap() { src.value = getPic() }
</script>
<template><img :src="src" @click="swap" /></template>`,
    })

    writeBytes(root, 'src/assets/inline-used.png', BIG)
    writeBytes(root, 'src/assets/util-used.png', BIG)
    writeBytes(root, 'src/assets/never-used.webp', BIG * 2)

    const result = await checkSite({ root, configFile: false, full: true })
    const hits = result.diagnostics.filter((d) => d.code === 'LARGE_IMAGE_ASSET')
    expect(hits.map((d) => path.basename(d.file)).sort()).toEqual([
      'inline-used.png',
      'util-used.png',
    ])
  }, 30_000)
})

describe('[STRICT_STATIC_VIOLATION] owner stack chain propagation', () => {
  it('propagates full slot-wrapper component chain and diagnostic.related in both vite build and checkSite({ full: true })', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
      'src/components/Counter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button type="button" @click="inc">{{ count }}</button></template>`,
      'src/components/StaticCard.vue': `<template>
  <section class="card">
    <slot />
  </section>
</template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import StaticCard from '../components/StaticCard.vue'
import Counter from '../components/Counter.vue'
</script>
<template>
  <main>
    <StaticCard>
      <Counter />
    </StaticCard>
  </main>
</template>`,
    })

    const buildDiags: CompileDiagnostic[] = []
    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [
          vueStatic({
            strictStatic: true,
            onDiagnostic: (d) => buildDiags.push(d),
          }),
        ],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain(
        'src/pages/index.vue -> src/components/StaticCard.vue -> src/components/Counter.vue',
      )
      expect(msg).toContain('Rendered by:')
      return true
    })

    const strictBuildDiag = buildDiags.find((d) => d.code === 'STRICT_STATIC_VIOLATION')
    expect(strictBuildDiag?.related?.map((r) => r.file)).toEqual([
      'src/components/Counter.vue',
      'src/components/StaticCard.vue',
      'src/pages/index.vue',
    ])

    const checkRes = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { strictStatic: true },
    })
    expect(checkRes.ok).toBe(false)
    const strictCheckDiag = checkRes.diagnostics.find((d) => d.code === 'STRICT_STATIC_VIOLATION')
    expect(strictCheckDiag).toBeDefined()
    expect(strictCheckDiag!.message).toContain(
      'src/pages/index.vue -> src/components/StaticCard.vue -> src/components/Counter.vue',
    )
    expect(strictCheckDiag!.related?.map((r) => r.file)).toEqual([
      'src/components/Counter.vue',
      'src/components/StaticCard.vue',
      'src/pages/index.vue',
    ])
  }, 30_000)
})
