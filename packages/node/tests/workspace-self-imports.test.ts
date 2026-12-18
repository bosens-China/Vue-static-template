import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile } from '../src/index.js'

const tempDirs: string[] = []

function createTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-node-self-import-'))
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
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node workspace self-imports & custom aliases', () => {
  it('classifies package.json self-referenced composables and custom aliases as local modules without vendor leakage', async () => {
    const rootDir = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/node-ui',
          type: 'module',
          exports: {
            './composables/*': {
              import: './src/composables/*.ts',
              default: './src/composables/*.ts',
            },
          },
          imports: {
            '#utils/*': './src/utils/*.ts',
          },
        },
        null,
        2,
      ),
      'src/composables/useTip.ts': `import { ref } from 'vue'
export function useTip() {
  const msg = ref('hello')
  return { msg, set: (v: string) => { msg.value = v } }
}
`,
      'src/utils/fmt.ts': `export function fmt(v: string): string {
  return '[' + v + ']'
}
`,
      'src/data/title.ts': `export const TITLE = 'Node Self Import'
`,
      'src/components/Child.vue': `<script setup lang="ts">
import { useTip } from '../composables/useTip'

const { msg, set } = useTip()
</script>
<template>
  <button type="button" @click="set('child')">{{ msg }}</button>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { useTip } from '@acme/node-ui/composables/useTip'
import { fmt } from '#utils/fmt'
import { TITLE } from '~/data/title'
import Child from '../components/Child.vue'

const { msg, set } = useTip()
function onClick() {
  set(fmt('done'))
}
</script>
<template>
  <main>
    <h1>{{ TITLE }}</h1>
    <button type="button" @click="onClick">{{ msg }}</button>
    <Child />
  </main>
</template>
`,
    })

    const result = await compileFile(path.join(rootDir, 'src/pages/index.vue'), {
      rootDir,
      alias: { '~/': './src/' },
    })

    expect(result.html).toContain('<h1>Node Self Import</h1>')
    expect(result.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const composableScripts = result.scripts.filter((s) =>
      s.fileName.startsWith('assets/js/composables/'),
    )
    expect(composableScripts.map((s) => s.fileName)).toEqual(['assets/js/composables/use-tip.js'])
    expect(result.scripts.some((s) => s.fileName === 'assets/js/utils/fmt.js')).toBe(true)
  })
})
