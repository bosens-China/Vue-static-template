import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'

const pkgRoot = fileURLToPath(new URL('..', import.meta.url))

describe('0 B JS static guard', () => {
  it('compiles a minimal LuButton page via @vue-static-template/node with zero emitted JS', async () => {
    const source = `<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <main>
    <LuButton variant="primary">发布构建</LuButton>
    <LuButton icon="zap" size="sm">零运行时</LuButton>
  </main>
</template>
`
    const result = await compileSource(source, {
      rootDir: pkgRoot,
      filePath: resolve(pkgRoot, 'src/__static_guard__.vue'),
      template: true,
    })

    expect(result.scripts).toEqual([])
    expect(result.npmImports).toEqual([])
    expect(Object.keys(result.files).filter((f) => f.endsWith('.js'))).toEqual([])
    expect(result.html).not.toMatch(/<script\b/i)
    expect(result.html).toContain('发布构建')
    expect(result.html).toContain('零运行时')
    expect(result.html).toContain('<svg')
    expect(result.css.length).toBeGreaterThan(0)
  })
})
