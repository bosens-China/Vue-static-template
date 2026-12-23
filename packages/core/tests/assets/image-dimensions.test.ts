import { describe, expect, it } from 'vitest'
import { compilePage, type StaticDataResolver } from '../../src/index.js'

function makeResolver(
  files: Record<string, string>,
  dims?: Record<string, { width: number; height: number } | null>,
  publicAssets?: Record<string, string>,
): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('./')) return null
      const base = importer.slice(0, importer.lastIndexOf('/') + 1)
      const full = `${base}${specifier.slice(2)}`
      return full in files ? full : null
    },
    readFile(filePath) {
      return files[filePath] ?? ''
    },
    readBinaryFile(filePath) {
      return new TextEncoder().encode(files[filePath] ?? '')
    },
    async loadStaticData() {
      return {}
    },
    ...(publicAssets
      ? {
          resolvePublicAsset(urlPath) {
            return publicAssets[urlPath] ?? null
          },
        }
      : {}),
    ...(dims
      ? {
          resolveImageDimensions(filePath) {
            return dims[filePath] ?? null
          },
        }
      : {}),
  }
}

describe('compilePage static <img> auto image dimensions', () => {
  const files: Record<string, string> = {
    '/src/pages/hero.png': 'png',
    '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import hero from './hero.png'
const dynSrc = ref(hero)
const dynW = ref(100)
const extra = { loading: 'lazy' }
</script>
<template>
  <img id="a" :src="hero" alt="A" />
  <img id="b" src="./hero.png" alt="B" />
  <img id="c" :src="hero" width="50" alt="C" />
  <img id="d" :src="hero" height="50" alt="D" />
  <img id="e" :src="hero" :width="dynW" alt="E" />
  <img id="f" :src="hero" v-bind="extra" alt="F" />
  <img id="g" :src="dynSrc" alt="G" />
</template>
`,
  }

  it('leaves output unchanged when resolver omits resolveImageDimensions', async () => {
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: makeResolver(files),
      format: false,
    })
    expect(res.html).not.toMatch(/id="a"[^>]*width=/)
    expect(res.html).not.toMatch(/id="a"[^>]*height=/)
    expect(res.html).not.toMatch(/id="b"[^>]*width=/)
    expect(res.html).not.toMatch(/id="b"[^>]*height=/)
    expect(res.html).toMatch(/id="c"[^>]*width="50"/)
    expect(res.html).toMatch(/id="d"[^>]*height="50"/)
  })

  it('injects rounded integer dimensions only on static local <img> without explicit width/height/spread', async () => {
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: makeResolver(files, { '/src/pages/hero.png': { width: 640.4, height: 359.6 } }),
      format: false,
    })
    expect(res.html).toMatch(/id="a"[^>]*width="640"[^>]*height="360"/)
    expect(res.html).toMatch(/id="b"[^>]*width="640"[^>]*height="360"/)
    expect(res.html).toMatch(/id="c"[^>]*width="50"/)
    expect(res.html).not.toMatch(/id="c"[^>]*height=/)
    expect(res.html).toMatch(/id="d"[^>]*height="50"/)
    expect(res.html).not.toMatch(/id="d"[^>]*width=/)
    expect(res.html).not.toMatch(/id="e"[^>]*height=/)
    expect(res.html).not.toMatch(/id="f"[^>]*width=/)
    expect(res.html).not.toMatch(/id="g"[^>]*width=/)
  })

  it('tracks literal relative and public <img> files in usedFiles and injects public image dimensions', async () => {
    const literalFiles: Record<string, string> = {
      '/src/pages/logo.svg': '<svg viewBox="0 0 120 40"></svg>',
      '/src/pages/index.vue': `<template>
  <img id="rel" src="./logo.svg" alt="Logo" />
  <img id="pub" src="/hero.png" alt="Hero" />
</template>
`,
    }
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: makeResolver(
        literalFiles,
        {
          '/src/pages/logo.svg': { width: 120, height: 40 },
          '/public/hero.png': { width: 1280, height: 720 },
        },
        { '/hero.png': '/public/hero.png' },
      ),
      format: false,
    })
    expect(res.html).toMatch(/id="rel"[^>]*width="120"[^>]*height="40"/)
    expect(res.html).toMatch(/id="pub"[^>]*src="\/hero\.png"[^>]*width="1280"[^>]*height="720"/)
    expect(res.usedFiles).toContain('/src/pages/logo.svg')
    expect(res.usedFiles).toContain('/public/hero.png')
  })
})
