import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSfc as checkSfcBrowser } from '../../../src/browser.js'
import { checkSfc } from '../../../src/index.js'

function collectVueFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectVueFiles(full))
    else if (full.endsWith('.vue')) out.push(full)
  }
  return out.sort()
}

describe('SFC bidirectional static checker', () => {
  it('UNKNOWN_PAGE_PROPERTY: flags invalid usePage() properties in script & template with suggestions', () => {
    const source = `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const page = usePage()
const badA = page.routePath
const { path: badB } = page
const good = page.pathname
function shadowed(page: { routePath: string }) {
  return page.routePath
}
</script>
<template>
  <div>{{ badA }} {{ badB }} {{ good }} {{ shadowed({ routePath: '/' }) }} {{ page.rootPrefx }}</div>
</template>
`
    for (const res of [
      checkSfc(source, { filename: 'PageProps.vue' }),
      checkSfcBrowser(source, { filename: 'PageProps.vue' }),
    ]) {
      expect(res.ok).toBe(false)
      const errs = res.errors.filter((e) => e.code === 'UNKNOWN_PAGE_PROPERTY')
      expect(errs).toHaveLength(3)
      expect(errs[0]!.message).toContain('routePath')
      expect(errs[0]!.message).toContain('pathname')
      expect(errs[0]!.message).toContain('route')
      expect(errs[1]!.message).toContain('path')
      expect(errs[1]!.message).toContain('pathname')
      expect(errs[2]!.message).toContain('rootPrefx')
      expect(errs[2]!.message).toContain('rootPrefix')
      for (const err of errs) {
        expect(err.frame).toBeTruthy()
        expect(err.hint).toBeTruthy()
        expect(err.docsUrl).toBeTruthy()
      }
    }
  })

  it('UNKNOWN_PAGE_PROPERTY: allows all valid PageContext keys', () => {
    const source = `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const page = usePage()
const summary = [
  page.pathname,
  page.route,
  page.params.slug,
  page.rootPrefix,
  page.base,
  page.site,
  page.url,
  page.meta?.title,
  page.frontmatter,
  page.headings.length,
]
</script>
<template>
  <p>{{ summary.length }} {{ page.pathname }}</p>
</template>
`
    const res = checkSfc(source, { filename: 'ValidPage.vue' })
    expect(res).toEqual({ ok: true, errors: [], warnings: [] })
  })

  it('UNIMPORTED_COMPONENT: catches unknown tags with typo suggestions and allows HTML/SVG/MathML/slot/template', () => {
    const source = `<script setup lang="ts">
import LuButton from './LuButton.vue'
</script>
<template>
  <LuButton />
  <LuButon />
  <missing-card />
  <svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0%" /></linearGradient></defs></svg>
  <math><mrow><mfrac><mi>a</mi><mn>2</mn></mfrac></mrow></math>
  <template><slot /></template>
</template>
`
    const res = checkSfc(source, { filename: 'Components.vue' })
    expect(res.ok).toBe(false)
    const errs = res.errors.filter((e) => e.code === 'UNIMPORTED_COMPONENT')
    expect(errs).toHaveLength(2)
    expect(errs[0]!.message).toContain('<LuButon>')
    expect(errs[0]!.message).toContain('<LuButton>')
    expect(errs[1]!.message).toContain('<missing-card>')
  })

  it('UNDECLARED_TEMPLATE_IDENTIFIER: catches undeclared identifiers while respecting props, v-for, #slot, and globals', () => {
    const source = `<script setup lang="ts">
const { items } = defineProps<{ items: Array<{ id: string; label: string }> }>()
const title = 'Hello'
function onPick(id: string) {
  console.log(id)
}
</script>
<template>
  <h1>{{ titl }}</h1>
  <p>{{ Math.max(1, items.length) }} {{ title }}</p>
  <ul>
    <li v-for="(item, idx) in items" :key="item.id">
      <button @click="onPick(item.id)">{{ idx }}: {{ item.label }}</button>
    </li>
  </ul>
  <p>{{ unknownFlag ? 'yes' : 'no' }}</p>
</template>
`
    const res = checkSfc(source, { filename: 'Identifiers.vue' })
    expect(res.ok).toBe(false)
    const errs = res.errors.filter((e) => e.code === 'UNDECLARED_TEMPLATE_IDENTIFIER')
    expect(errs).toHaveLength(2)
    expect(errs[0]!.message).toContain('`titl`')
    expect(errs[0]!.message).toContain('`title`')
    expect(errs[1]!.message).toContain('`unknownFlag`')
  })

  it('UNDECLARED_TEMPLATE_IDENTIFIER: allows bare type-based defineProps, #slot locals, and $event/$emit', () => {
    const source = `<script setup lang="ts">
import MyList from './MyList.vue'
defineProps<{ heading: string }>()
const emit = defineEmits<{ select: [val: string] }>()
</script>
<template>
  <h2>{{ heading }}</h2>
  <MyList>
    <template #default="{ row }">
      <button @click="emit('select', row.name)">{{ row.name }}</button>
    </template>
  </MyList>
</template>
`
    const res = checkSfc(source, { filename: 'BareProps.vue' })
    expect(res).toEqual({ ok: true, errors: [], warnings: [] })
  })

  it('UNMATCHED_TEMPLATE_REF: warns when useTemplateRef key is absent from template', () => {
    const source = `<script setup lang="ts">
import { useTemplateRef } from '@vue-static-template/core'
const matched = useTemplateRef('inputEl')
const missing = useTemplateRef('inputE')
function focusBoth() {
  matched.value?.focus()
  missing.value?.focus()
}
</script>
<template>
  <input ref="inputEl" />
  <button @click="focusBoth">Focus</button>
</template>
`
    const res = checkSfc(source, { filename: 'TemplateRefs.vue' })
    expect(res.ok).toBe(true)
    expect(res.errors).toEqual([])
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings[0]!.code).toBe('UNMATCHED_TEMPLATE_REF')
    expect(res.warnings[0]!.severity).toBe('warn')
    expect(res.warnings[0]!.message).toContain("useTemplateRef('inputE')")
    expect(res.warnings[0]!.message).toContain('ref="inputEl"')
  })

  it('UNUSED_COMPONENT_IMPORT: warns on unused .vue imports but allows kebab-case or script usage', () => {
    const source = `<script setup lang="ts">
import UsedCard from './UsedCard.vue'
import UsedKebab from './UsedKebab.vue'
import UnusedBadge from './UnusedBadge.vue'
</script>
<template>
  <UsedCard />
  <used-kebab />
</template>
`
    const res = checkSfc(source, { filename: 'UnusedComp.vue' })
    expect(res.ok).toBe(true)
    expect(res.errors).toEqual([])
    expect(res.warnings.map((w) => w.code)).toEqual(['UNUSED_COMPONENT_IMPORT'])
    expect(res.warnings[0]!.message).toContain('UnusedBadge')
  })

  it('UNUSED_SCRIPT_BINDING: warns on unused top-level ref/computed/function and ignores _-prefixed bindings', () => {
    const source = `<script setup lang="ts">
import { computed, ref } from '@vue-static-template/core'
const usedRef = ref(1)
const unusedRef = ref(0)
const _ignoredRef = ref(0)
const unusedComputed = computed(() => usedRef.value * 2)
function usedFn() {
  usedRef.value++
}
function unusedFn() {
  return unusedFn()
}
const unusedArrow = () => 42
const _ignoredArrow = () => 0
</script>
<template>
  <button @click="usedFn">{{ usedRef }}</button>
</template>
`
    const res = checkSfc(source, { filename: 'UnusedBindings.vue' })
    expect(res.ok).toBe(true)
    expect(res.errors).toEqual([])
    const warnings = res.warnings.filter((w) => w.code === 'UNUSED_SCRIPT_BINDING')
    expect(warnings).toHaveLength(4)
    expect(warnings.map((w) => w.message)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('`unusedRef`'),
        expect.stringContaining('`unusedComputed`'),
        expect.stringContaining('`unusedFn`'),
        expect.stringContaining('`unusedArrow`'),
      ]),
    )
  })

  it('INVALID_TEMPLATE_STRUCTURE: checks duplicate attrs, orphan v-else, empty exprs, and interactive nesting', () => {
    const source = `<script setup lang="ts">
const id = 'a'
const cls = 'active'
const sty = 'color: red'
const show = true
const href = '/home'
</script>
<template>
  <div class="box" :class="cls" style="margin: 0" :style="sty" :href></div>
  <div id="x" id="y"></div>
  <div id="x" :id="id"></div>
  <p v-else>orphan else</p>
  <p v-else-if="show">orphan else-if</p>
  <div v-if="">empty if</div>
  <a :href="">empty bind</a>
  <a href="/outer"><span><a href="/inner">nested</a></span></a>
  <button><span><button>nested</button></span></button>
</template>
`
    const res = checkSfc(source, { filename: 'Structure.vue' })
    expect(res.ok).toBe(false)
    const errs = res.errors.filter((e) => e.code === 'INVALID_TEMPLATE_STRUCTURE')
    expect(errs.length).toBeGreaterThanOrEqual(8)
    const msgs = errs.map((e) => e.message).join('\n')
    expect(msgs).toContain('Duplicate attribute `id`')
    expect(msgs).toContain('Duplicate attribute `id` and `:id`')
    expect(msgs).toContain('Orphan `v-else`')
    expect(msgs).toContain('Orphan `v-else-if`')
    expect(msgs).toContain('empty expression')
    expect(msgs).toContain('`<a>` cannot be nested inside another `<a>`')
    expect(msgs).toContain('`<button>` cannot be nested inside another `<button>`')
    expect(msgs).not.toContain('`class`')
    expect(msgs).not.toContain('`style`')
  })

  it('reports NO_V_BIND_ALIAS, NO_V_ON_ALIAS, and NO_V_SLOT_ALIAS in checkSfc while keeping compilation non-blocking', () => {
    const source = `<script setup lang="ts">
import Card from './Card.vue'
const url = '/about'
function handleClick() {}
</script>
<template>
  <a v-bind:href="url">link</a>
  <button v-on:click="handleClick">go</button>
  <Card><template v-slot:header>hi</template></Card>
</template>
`
    const res = checkSfc(source, { filename: 'Aliases.vue' })
    expect(res.ok).toBe(false)
    expect(res.errors.map((e) => e.code)).toEqual([
      'NO_V_BIND_ALIAS',
      'NO_V_ON_ALIAS',
      'NO_V_SLOT_ALIAS',
    ])
  })

  it('reports zero errors and zero warnings across all sites/*/src/**/*.vue files', () => {
    const sitesRoot = path.resolve(import.meta.dirname, '../../../../../sites')
    const vueFiles = ['home', 'framework', 'lulu', 'hooks'].flatMap((site) =>
      collectVueFiles(path.join(sitesRoot, site, 'src')),
    )
    expect(vueFiles.length).toBeGreaterThan(40)

    const failures: Array<{ file: string; errors: unknown[]; warnings: unknown[] }> = []
    for (const file of vueFiles) {
      const source = fs.readFileSync(file, 'utf8')
      const res = checkSfc(source, { filename: file })
      if (res.errors.length > 0 || res.warnings.length > 0) {
        failures.push({
          file: path.relative(sitesRoot, file),
          errors: res.errors.map((e) => `${e.code}:${e.line} ${e.message}`),
          warnings: res.warnings.map((w) => `${w.code}:${w.line} ${w.message}`),
        })
      }
    }
    expect(failures).toEqual([])
  })
})
