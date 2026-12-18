import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile } from '../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-composables-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node composables support', () => {
  it('emits transpiled composables/*.js with bare reactivity imports and modulepreload links', async () => {
    const rootDir = createFixture({
      'src/composables/useToggle.ts': `import { ref } from '@vue-static-template/node'

export function useToggle(initial = false) {
  const active = ref(initial)
  function toggle(): void {
    active.value = !active.value
  }
  return { active, toggle }
}
`,
      'src/pages/panel.vue': `<script setup lang="ts">
import { useToggle } from '../composables/useToggle'

const { active, toggle } = useToggle(false)
</script>
<template>
  <button type="button" @click="toggle">{{ active ? 'ON' : 'OFF' }}</button>
</template>
`,
    })

    const result = await compileFile('src/pages/panel.vue', {
      rootDir,
      template: true,
      pagePrefix: 'panel',
    })

    expect(result.npmImports).toContain('@vue-static-template/core/reactivity')
    const composableJs = result.files['assets/js/composables/use-toggle.js']
    const pageJs = result.files['assets/js/pages/panel.js']
    expect(composableJs).toBeDefined()
    expect(composableJs).toContain("from '@vue-static-template/core/reactivity'")
    expect(composableJs).not.toContain(': void')
    expect(pageJs).toContain("from '@vue-static-template/core/reactivity'")
    expect(pageJs).toContain('../composables/use-toggle.js')
    expect(result.html).toContain(
      '<link rel="modulepreload" href="./assets/js/composables/use-toggle.js"',
    )
  })

  it('recursively transpiles nested composable imports and rewrites bare npm imports inside composables', async () => {
    const rootDir = createFixture({
      'src/composables/useStorage.ts': `import { ref } from '@vue-static-template/node'

export function useStorage(key: string) {
  return ref(key)
}
`,
      'src/composables/useDebouncedStore.ts': `import { debounce } from 'lodash-es'
import { useStorage } from './useStorage'

export function useDebouncedStore(key: string) {
  const val = useStorage(key)
  const set = debounce((next: string) => {
    val.value = next
  }, 50)
  return { val, set }
}
`,
      'src/pages/store.vue': `<script setup lang="ts">
import { useDebouncedStore } from '../composables/useDebouncedStore'

const { val, set } = useDebouncedStore('k')
function update() {
  set('next')
}
</script>
<template>
  <button type="button" @click="update">{{ val }}</button>
</template>
`,
    })

    const res = await compileFile('src/pages/store.vue', {
      rootDir,
      template: true,
      pagePrefix: 'store',
      resolveImport: (spec) => `https://esm.sh/${spec}`,
    })

    expect(res.npmImports).toContain('@vue-static-template/core/reactivity')
    expect(res.npmImports).toContain('lodash-es')
    expect(res.files['assets/js/composables/use-debounced-store.js']).toContain(
      "from 'https://esm.sh/lodash-es'",
    )
    expect(res.files['assets/js/composables/use-debounced-store.js']).toContain(
      "from './use-storage.js'",
    )
    expect(res.files['assets/js/composables/use-storage.js']).toContain(
      "from 'https://esm.sh/@vue-static-template/core/reactivity'",
    )
    expect(res.html).toContain('assets/js/composables/use-storage.js')
  })
})
