import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compilePage, type StaticDataResolver } from '../../../src/index.js'

function createTrackingResolver(
  files: Record<string, string>,
  options?: {
    bareMap?: Record<string, string>
    staticData?: Record<string, Record<string, unknown>>
  },
): {
  resolver: StaticDataResolver
  resolvedSpecs: string[]
  readFiles: string[]
  loadedStaticData: string[]
} {
  const resolvedSpecs: string[] = []
  const readFiles: string[] = []
  const loadedStaticData: string[] = []

  const resolver: StaticDataResolver = {
    resolveImport(specifier, importer) {
      resolvedSpecs.push(`${importer} -> ${specifier}`)
      if (options?.bareMap && specifier in options.bareMap) {
        return options.bareMap[specifier]!
      }
      let base: string | null = null
      if (specifier.startsWith('@/')) {
        base = path.posix.normalize(`/src/${specifier.slice(2)}`)
      } else if (specifier.startsWith('.')) {
        base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), specifier))
      }
      if (!base) return null
      for (const candidate of [
        base,
        `${base}.ts`,
        `${base}.js`,
        `${base}.vue`,
        `${base}/index.ts`,
        `${base}/index.js`,
      ]) {
        if (candidate in files) return candidate
      }
      return null
    },
    readFile(filePath) {
      readFiles.push(filePath)
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      loadedStaticData.push(filePath)
      if (options?.staticData && filePath in options.staticData) {
        return options.staticData[filePath]!
      }
      throw new Error(`Unexpected loadStaticData call for ${filePath}`)
    },
  }

  return { resolver, resolvedSpecs, readFiles, loadedStaticData }
}

describe('single-level barrel .vue static unwrapping', () => {
  it('unwraps named static re-exports and aliases without loading unused barrel components', async () => {
    const files: Record<string, string> = {
      '/src/components/index.ts': `
export { default as LuButton } from './LuButton.vue'
export { default as LuCard } from './LuCard.vue'
export { default as UnusedHeavyModal } from './UnusedHeavyModal.vue'
export type LuButtonProps = { label: string }
`,
      '/src/components/LuButton.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><button class="lu-btn">{{ label }}</button></template>
`,
      '/src/components/LuCard.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><section class="lu-card"><h2>{{ title }}</h2><slot /></section></template>
`,
      '/src/components/UnusedHeavyModal.vue': `<template><div class="should-never-load"></div></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { LuButton, LuCard as Card, type LuButtonProps } from '@/components'
const cfg: LuButtonProps = { label: 'Save' }
</script>
<template>
  <Card title="Demo">
    <LuButton :label="cfg.label" />
  </Card>
</template>
`,
    }

    const tracked = createTrackingResolver(files)
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: tracked.resolver,
      format: false,
    })

    expect(result.html).toContain('<section class="lu-card">')
    expect(result.html).toContain('<h2>Demo</h2>')
    expect(result.html).toContain('<button class="lu-btn">Save</button>')
    expect(result.scripts).toEqual([])
    expect(tracked.loadedStaticData).toEqual([])
    expect(tracked.readFiles).not.toContain('/src/components/UnusedHeavyModal.vue')
    expect(tracked.resolvedSpecs.some((s) => s.includes('UnusedHeavyModal'))).toBe(false)
    expect(result.usedFiles).toContain('/src/components/index.ts')
    expect(result.usedFiles).toContain('/src/components/LuButton.vue')
    expect(result.usedFiles).toContain('/src/components/LuCard.vue')
  })

  it('unwraps bare package barrels including interactive components and local-import re-exports', async () => {
    const files: Record<string, string> = {
      '/node_modules/@demo/ui/src/index.ts': `
import ToggleBtn from './ToggleBtn.vue'
export { ToggleBtn }
export { default as TagBadge } from './TagBadge.vue'
export { default as NeverLoaded } from './NeverLoaded.vue'
`,
      '/node_modules/@demo/ui/src/ToggleBtn.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template><button class="toggle" @click="toggle">{{ open ? 'ON' : 'OFF' }}</button></template>
`,
      '/node_modules/@demo/ui/src/TagBadge.vue': `<script setup lang="ts">
const { text } = defineProps<{ text: string }>()
</script>
<template><span class="badge">{{ text }}</span></template>
`,
      '/node_modules/@demo/ui/src/NeverLoaded.vue': `<template><div>never</div></template>`,
      '/src/pages/home.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import { ToggleBtn, TagBadge } from '@demo/ui'
const showBadge = ref(true)
</script>
<template>
  <ToggleBtn />
  <TagBadge v-if="showBadge" text="New" />
</template>
`,
    }

    const tracked = createTrackingResolver(files, {
      bareMap: { '@demo/ui': '/node_modules/@demo/ui/src/index.ts' },
    })
    const result = await compilePage({
      entryFile: '/src/pages/home.vue',
      resolver: tracked.resolver,
      format: false,
    })

    expect(result.html).toContain('class="toggle"')
    expect(result.html).toContain('OFF')
    expect(result.html).toContain('<span class="badge">New</span>')
    expect(result.scripts.some((s) => s.fileName.includes('toggle-btn'))).toBe(true)
    expect(result.npmImports).not.toContain('@demo/ui')
    expect(tracked.loadedStaticData).toEqual([])
    expect(tracked.readFiles).not.toContain('/node_modules/@demo/ui/src/NeverLoaded.vue')
  })

  it('supports mixed barrel imports with both .vue components and static data exports', async () => {
    const files: Record<string, string> = {
      '/src/ui/index.ts': `
export { default as LuTag } from './LuTag.vue'
export const DEFAULT_LABEL = 'Static Label'
`,
      '/src/ui/LuTag.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><span class="tag">{{ label }}</span></template>
`,
      '/src/pages/mixed.vue': `<script setup lang="ts">
import { LuTag, DEFAULT_LABEL } from '@/ui'
</script>
<template><LuTag :label="DEFAULT_LABEL" /></template>
`,
    }

    const tracked = createTrackingResolver(files, {
      staticData: { '/src/ui/index.ts': { DEFAULT_LABEL: 'Static Label' } },
    })
    const result = await compilePage({
      entryFile: '/src/pages/mixed.vue',
      resolver: tracked.resolver,
      format: false,
    })

    expect(result.html).toContain('<span class="tag">Static Label</span>')
    expect(tracked.loadedStaticData).toEqual(['/src/ui/index.ts'])
  })

  it('stays single-level and does not recursively unwrap nested JS/TS barrels', async () => {
    const files: Record<string, string> = {
      '/src/ui/index.ts': `export { LuButton } from './sub.ts'`,
      '/src/ui/sub.ts': `export { default as LuButton } from './LuButton.vue'`,
      '/src/ui/LuButton.vue': `<template><button>Hi</button></template>`,
      '/src/pages/nested.vue': `<script setup lang="ts">
import { LuButton } from '@/ui'
</script>
<template><LuButton /></template>
`,
    }

    const tracked = createTrackingResolver(files, {
      staticData: { '/src/ui/index.ts': { LuButton: {} } },
    })
    const result = await compilePage({
      entryFile: '/src/pages/nested.vue',
      resolver: tracked.resolver,
      format: false,
    })

    expect(tracked.readFiles).not.toContain('/src/ui/sub.ts')
    expect(tracked.readFiles).not.toContain('/src/ui/LuButton.vue')
    expect(result.html).toContain('<LuButton></LuButton>')
  })
})
