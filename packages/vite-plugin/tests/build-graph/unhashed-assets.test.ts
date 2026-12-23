import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import vueStatic from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

describe("same-name images with `hash: 'none'`", () => {
  it('numbers assets in route order even when an earlier page compiles slower', async () => {
    const page = (dir: string, data: string) =>
      `<script setup lang="ts">\nimport { label } from '../data/${data}'\nimport logo from '../${dir}/logo.png'\n</script>\n<template><main><p>{{ label }}</p><img :src="logo" alt="" /></main></template>\n`
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body></body></html>',
      'src/data/slow.ts': `await new Promise((resolve) => setTimeout(resolve, 150))\nexport const label = 'slow'\n`,
      'src/data/fast.ts': `export const label = 'fast'\n`,
      'src/one/logo.png': 'image-one',
      'src/two/logo.png': 'image-two',
      'src/pages/a.vue': page('one', 'slow'),
      'src/pages/b.vue': page('two', 'fast'),
    })
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { assetsInlineLimit: 0 },
      plugins: [vueStatic({ hash: 'none' })],
    })
    const read = (rel: string) => fs.readFileSync(path.join(root, 'dist', rel), 'utf-8')
    expect(read('a.html')).toContain('assets/images/logo.png')
    expect(read('b.html')).toContain('assets/images/logo-2.png')
    expect(read('assets/images/logo.png')).toBe('image-one')
    expect(read('assets/images/logo-2.png')).toBe('image-two')
  }, 30_000)
})
