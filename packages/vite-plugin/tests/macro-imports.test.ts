import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { computed, definePageMeta, ref, useId, useTemplateRef, vueStatic } from '../src/index.js'
import type { TemplateRef } from '../src/reactivity/index.js'

const tempDirs: string[] = []

function createTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-macro-test-'))
  tempDirs.push(dir)

  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
  }

  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('vite-plugin-vue-static explicit macro imports', () => {
  it('builds explicit macro imports with zero vendor chunk and guards runtime stub calls', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>Macro Test</title></head>
  <body><div id="app"></div></body>
</html>`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref, computed, useTemplateRef, useId, definePageMeta } from 'vite-plugin-vue-static'

definePageMeta({ title: 'Explicit Vite Imports' })
const fieldId = useId()
const count = ref(1)
const doubled = computed(() => count.value * 2)
const btn = useTemplateRef<HTMLButtonElement>('btn')

function inc() {
  count.value++
  if (btn.value) btn.value.dataset.total = String(doubled.value)
}
</script>
<template>
  <button ref="btn" :id="fieldId" type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const outHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    const pageJsDir = path.join(distDir, 'assets/js/pages')
    const pageJsFile = fs.readdirSync(pageJsDir).find((f) => /^index-[\w-]+\.js$/.test(f))!
    expect(pageJsFile).toBeDefined()
    const outJs = fs.readFileSync(path.join(pageJsDir, pageJsFile), 'utf-8')

    expect(outHtml).toContain('<title>Explicit Vite Imports</title>')
    expect(outHtml).toContain('id="v-id-1"')
    expect(outJs).not.toContain('vite-plugin-vue-static')
    expect(fs.existsSync(path.join(distDir, 'assets/js/vendor'))).toBe(false)

    const count = ref(2)
    expect(computed(() => count.value * 3).value).toBe(6)
    expect(() => useTemplateRef('btn')).toThrow(/compile-time primitive\/macro/)
    expect(() => useId()).toThrow(/compile-time primitive\/macro/)
    expect(() => definePageMeta({ title: 'x' })).toThrow(/compile-time primitive\/macro/)

    const dialogRef: TemplateRef<null> = ref(null)
    expect(dialogRef.value).toBeNull()
  })
})
