import fs from 'node:fs'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import {
  assertValidStaticLinks,
  createTempTracker,
  listFilesRecursive,
  repoRoot,
} from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

it('builds components and composables imported together from a package entry', async () => {
  const root = createTempProject({
    'index.html': '<!doctype html><html><head></head><body></body></html>',
    'package.json': JSON.stringify({ name: 'host-app', type: 'module' }),
    'node_modules/my-ui/package.json': JSON.stringify({
      name: 'my-ui',
      type: 'module',
      exports: { '.': './src/index.js' },
    }),
    'node_modules/my-ui/src/index.js': [
      "export { default as UiDialog } from './UiDialog.vue'",
      "export { default as UiBadge } from './UiBadge.vue'",
      "export { useDialog } from './use-dialog.js'",
      'export function formatBadge(n) { return `#${n}` }',
    ].join('\n'),
    'node_modules/my-ui/src/use-dialog.js': `import { ref } from '@vue-static-template/core/reactivity'
export function useDialog() {
  const open = ref(false)
  return { open, toggle: () => { open.value = !open.value } }
}
`,
    'node_modules/my-ui/src/UiDialog.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><dialog class="ui-dialog">{{ title }}</dialog></template>
`,
    'node_modules/my-ui/src/UiBadge.vue': '<template><i class="ui-badge">new</i></template>\n',
    'src/pages/static.vue': `<script setup lang="ts">
import {
  UiDialog,
  UiBadge as Badge,
} from 'my-ui'
</script>
<template><main><UiDialog title="Hi" /><Badge /></main></template>
`,
    'src/pages/erased.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import {
  UiDialog,
  formatBadge,
} from 'my-ui'
const n = ref(1)
const bump = () => { n.value++ }
</script>
<template><main><button @click="bump">{{ formatBadge(n) }}</button><UiDialog title="Erased" /></main></template>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import { UiDialog, useDialog } from 'my-ui'
const { open, toggle } = useDialog()
</script>
<template><main><button @click="toggle">{{ open }}</button><UiDialog title="Hi" /></main></template>
`,
  })
  fs.mkdirSync(path.join(root, 'node_modules/@vue-static-template'), { recursive: true })
  fs.symlinkSync(
    path.join(repoRoot, 'packages/core'),
    path.join(root, 'node_modules/@vue-static-template/core'),
    process.platform === 'win32' ? 'junction' : 'dir',
  )
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    build: { minify: false },
    plugins: [vueStatic()],
  })

  const dist = path.join(root, 'dist')
  const files = listFilesRecursive(dist)
  const read = (rel: string) => fs.readFileSync(path.join(dist, rel), 'utf-8')
  for (const page of ['index.html', 'static.html', 'erased.html']) {
    expect(read(page)).toContain('class="ui-dialog"')
    expect(read(page)).not.toMatch(/<UiDialog/i)
  }
  expect(read('static.html')).not.toContain('<script type="module"')
  assertValidStaticLinks(files, read)
  const js = files.filter((file) => file.endsWith('.js')).map(read)
  expect(js.some((code) => code.includes('useDialog'))).toBe(true)
  expect(js.some((code) => code.includes('formatBadge'))).toBe(true)
  expect(js.join('\n')).not.toContain('UiDialog')
  expect(js.join('\n')).not.toContain('.vue')
}, 30_000)
