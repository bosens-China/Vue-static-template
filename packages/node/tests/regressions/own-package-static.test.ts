import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, createNodeResolver } from '../../src/index.js'

const tempDirs: string[] = []

function makeProject(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-own-pkg-')))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('Node resolver own-package subpath resolution inside node_modules (H2)', () => {
  it('resolves own-package non-.vue subpath exports from inside node_modules SFCs and folds to 0 B JS', async () => {
    const root = makeProject({
      'package.json': JSON.stringify({ name: 'node-host-app', type: 'module' }),
      'node_modules/@demo/ui/package.json': JSON.stringify({
        name: '@demo/ui',
        type: 'module',
        exports: {
          './UiBadge.vue': './src/UiBadge.vue',
          './utils/icons': './dist/utils/icons.js',
        },
      }),
      'node_modules/@demo/ui/dist/utils/icons.js':
        'export function getIconLabel(name) { return "icon:" + name }\n',
      'node_modules/@demo/ui/src/UiBadge.vue': `<script setup lang="ts">
import { getIconLabel } from '@demo/ui/utils/icons'
const { name } = defineProps<{ name: string }>()
const rendered = getIconLabel(name)
</script>
<template><span class="ui-badge">{{ rendered }}</span></template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import UiBadge from '@demo/ui/UiBadge.vue'
</script>
<template><main><UiBadge name="star" /></main></template>
`,
    })

    const resolver = createNodeResolver({ rootDir: root })
    const sfcInPkg = fs.realpathSync(path.join(root, 'node_modules/@demo/ui/src/UiBadge.vue'))
    const iconsInPkg = fs.realpathSync(path.join(root, 'node_modules/@demo/ui/dist/utils/icons.js'))
    const hostPage = path.join(root, 'src/pages/index.vue')

    expect(resolver.resolveImport('@demo/ui/utils/icons', sfcInPkg)).toBe(iconsInPkg)
    expect(resolver.resolveImport('@demo/ui/utils/icons', hostPage)).toBeNull()

    const compiled = await compileFile('src/pages/index.vue', { rootDir: root })
    expect(compiled.html).toContain('<span class="ui-badge">icon:star</span>')
    expect(compiled.scripts).toEqual([])
    expect(compiled.npmImports).toEqual([])
  })
})
