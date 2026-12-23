import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { compileFile } from '../../src/index.js'

const FILES: Record<string, string> = {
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
import { UiDialog, UiBadge as Badge } from 'my-ui'
</script>
<template><main><UiDialog title="Hi" /><Badge /></main></template>
`,
  'src/pages/index.vue': `<script setup lang="ts">
import { UiDialog, useDialog } from 'my-ui'
const { open, toggle } = useDialog()
</script>
<template><main><button @click="toggle">{{ open }}</button><UiDialog title="Hi" /></main></template>
`,
}

let rootDir = ''

beforeAll(() => {
  rootDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-barrel-')))
  for (const [relPath, content] of Object.entries(FILES)) {
    const absPath = path.join(rootDir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content)
  }
})

afterAll(() => fs.rmSync(rootDir, { recursive: true, force: true }))

describe('components imported from a package entry', () => {
  it('compiles re-exported .vue files and drops the package import', async () => {
    const res = await compileFile(path.join(rootDir, 'src/pages/static.vue'), { rootDir })
    expect(res.html).toContain('<dialog class="ui-dialog">Hi</dialog>')
    expect(res.html).toContain('<i class="ui-badge">new</i>')
    expect(res.npmImports).toEqual([])
    expect(res.scripts).toEqual([])
  })

  it('keeps only the composable in a mixed import', async () => {
    const res = await compileFile(path.join(rootDir, 'src/pages/index.vue'), { rootDir })
    expect(res.html).toContain('<dialog class="ui-dialog">Hi</dialog>')
    expect(res.npmImports).toContain('my-ui')
    expect(res.scripts.map((script) => script.code).join('\n')).toMatch(
      /import \{\s*useDialog\s*\} from ['"]my-ui['"]/,
    )
  })
})
