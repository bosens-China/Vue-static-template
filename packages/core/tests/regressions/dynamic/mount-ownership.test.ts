import { describe, expect, it } from 'vitest'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'

const PAGE = '/src/pages/index.vue'
const macros = (names: string) => `import { ${names} } from 'vite-plugin-vue-static'\n`
const sfc = (script: string, template: string) =>
  `<script setup lang="ts">\n${script}\n</script>\n<template>${template}</template>`

const COUNTER = sfc(
  `${macros('ref')}const { label } = defineProps<{ label: string }>()\nconst n = ref(0)\nfunction inc() { n.value++ }`,
  '<button class="c" @click="inc">{{ label }}{{ n }}</button>',
)

/** Signal-tier leaf: `bus.poke()` changes its state from outside, `log` records live effects. */
const LEAF = sfc(
  `${macros('ref, watchEffect')}const n = ref(0)\nbus.subs.push(() => { n.value++ })\nwatchEffect(() => { log.push(n.value) }, { flush: 'sync' })`,
  '<i>{{ n }}</i>',
)

/** Erased component: scalar state only, wrapping `body`. */
const shell = (body: string, imports: string) =>
  sfc(
    `${macros('ref')}${imports}\nconst open = ref(true)\nfunction flip() { open.value = !open.value }`,
    `<section><b class="flip" @click="flip">{{ open }}</b>${body}</section>`,
  )
const LEAF_IMPORT = `import Leaf from './Leaf.vue'`
const MID_IMPORT = `import Mid from './Mid.vue'`

describe('static v-for with stateful children inside a dynamic block', () => {
  it.each([
    ['objects', `const tabs = [{ id: 'a' }, { id: 'b' }]`, 'tab in tabs', 'tab.id'],
    ['destructured with index', `const tabs = [{ id: 'a' }]`, '({ id }, i) in tabs', 'id + i'],
    ['range', '', 'n in 2', 'String(n)'],
  ])('passes loop aliases as runtime props (%s)', async (_label, data, source, expr) => {
    const { doc, html } = await mountCompiledPage({
      [PAGE]: sfc(
        `${macros('ref')}import Counter from './Counter.vue'\n${data}\nconst show = ref(true)\nfunction toggle() { show.value = !show.value }`,
        `<div><a class="t" @click="toggle">t</a><p v-if="show"><Counter v-for="${source}" :key="${expr}" :label="${expr}" :title="${expr}" /></p></div>`,
      ),
      '/src/pages/Counter.vue': COUNTER,
    })
    const expected = { objects: ['a', 'b'], range: ['1', '2'] }[_label] ?? ['a0']
    const texts = () => doc.querySelectorAll('.c').map((el) => el.textContent.trim())
    expect(html).toContain(`title="${expected[0]}"`)
    expect(texts()).toEqual(expected.map((v) => `${v}0`))
    doc.querySelector('.c')!.click()
    expect(texts()[0]).toBe(`${expected[0]}1`)
    doc.querySelector('.t')!.click()
    expect(texts()).toEqual([])
    doc.querySelector('.t')!.click()
    expect(texts()).toEqual(expected.map((v) => `${v}0`))
    expect(doc.querySelector('.c')!.getAttribute('title')).toBe(expected[0])
  })
})

describe('unmounting an erased component stops effects below it', () => {
  const cases: Array<[string, Record<string, string>]> = [
    ['direct child', { Outer: shell('<Leaf />', LEAF_IMPORT) }],
    ['static loop', { Outer: shell('<Leaf v-for="i in 5" :key="i" />', LEAF_IMPORT) }],
    [
      'through an erased child',
      { Outer: shell('<Mid />', MID_IMPORT), Mid: shell('<Leaf />', LEAF_IMPORT) },
    ],
    [
      'mounted by a static erased child',
      { Outer: shell('<Mid />', MID_IMPORT), Mid: shell('<Leaf v-if="open" />', LEAF_IMPORT) },
    ],
    [
      'erased child of a signal component',
      {
        Outer: shell('<Mid />', MID_IMPORT).replace(
          "import { ref } from 'vite-plugin-vue-static'",
          "import { ref, watchEffect } from 'vite-plugin-vue-static'\nwatchEffect(() => {})",
        ),
        Mid: shell('<Leaf v-if="open" />', LEAF_IMPORT),
      },
    ],
  ]

  it.each(
    cases.flatMap(([name, files]) => [
      [name, 'v-if="show"', files] as const,
      [name, 'v-for="i in list" :key="i"', files] as const,
    ]),
  )('%s, %s', async (name, directive, files) => {
    const log: number[] = []
    const bus = { subs: [] as Array<() => void> }
    const { doc } = await mountCompiledPage(
      {
        [PAGE]: sfc(
          `${macros('ref')}import Outer from './Outer.vue'\nconst show = ref(true)\nconst list = ref([1])\nfunction hide() { show.value = false; list.value = [] }`,
          `<div><a class="hide" @click="hide">h</a><p><Outer ${directive} /></p></div>`,
        ),
        '/src/pages/Leaf.vue': LEAF,
        ...Object.fromEntries(
          Object.entries(files).map(([file, code]) => [`/src/pages/${file}.vue`, code]),
        ),
      },
      PAGE,
      { log, bus },
    )
    if (name.includes('erased child of') || name.startsWith('mounted by')) {
      // Remount the leaf after setup, when no ancestor scope is active any more.
      const flips = doc.querySelectorAll('.flip')
      flips.at(-1)!.click()
      flips.at(-1)!.click()
    }
    const poke = () => bus.subs.forEach((fn) => fn())
    log.length = 0
    poke()
    expect(log.length).toBeGreaterThan(0)
    doc.querySelector('.hide')!.click()
    log.length = 0
    poke()
    expect(log).toEqual([])
  })

  it('keeps fully erased trees free of the reactivity runtime', async () => {
    const { npmImports } = await mountCompiledPage({
      [PAGE]: sfc(
        `${macros('ref')}import Outer from './Outer.vue'\nconst show = ref(true)\nfunction hide() { show.value = false }`,
        '<div><a @click="hide">h</a><p><Outer v-if="show" /></p></div>',
      ),
      '/src/pages/Outer.vue': shell('<Counter label="x" />', `import Counter from './Counter.vue'`),
      '/src/pages/Counter.vue': COUNTER,
    })
    expect(npmImports).not.toContain('@vue-static-template/core/reactivity')
  })
})
