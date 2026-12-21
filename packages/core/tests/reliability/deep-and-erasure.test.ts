import { describe, expect, it } from 'vitest'
import { mountCompiledPage, mountCompiledSfc } from './helpers/compile-runner.js'

describe('Items 03, 04, 05 & 09: 14 Deep Mutation / Reference Cases, Prerender Sync & Coalesced Updates', () => {
  it('01-03. nested plain object writes, property addition/delete, and old-object detachment on replacement', async () => {
    const sfc = `<script setup lang="ts">
const user = ref<{ profile: { name: string; age: number }; extra?: string }>({
  profile: { name: 'Alice', age: 20 },
})
let detachedRef: { name: string; age: number } | null = null
function editNested() {
  user.value.profile.age++
  user.value.extra = 'vip'
}
function removeExtra() {
  delete user.value.extra
}
function replaceAndMutateOld() {
  detachedRef = user.value.profile
  user.value = { profile: { name: 'Bob', age: 30 } }
  detachedRef.age = 999
}
</script>
<template>
  <p class="out">{{ [user.profile.name, user.profile.age, Object.keys(user).join(',')].join(':') }}</p>
  <button class="b1" @click="editNested">1</button>
  <button class="b2" @click="removeExtra">2</button>
  <button class="b3" @click="replaceAndMutateOld">3</button>
</template>`

    const app = await mountCompiledSfc(sfc)
    expect(app.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const out = app.doc.querySelector('.out')!
    expect(out.textContent).toBe('Alice:20:profile')

    app.doc.querySelector('.b1')!.click()
    expect(out.textContent).toBe('Alice:21:profile,extra')

    app.doc.querySelector('.b2')!.click()
    expect(out.textContent).toBe('Alice:21:profile')

    const writesBeforeReplace = out.textWriteCount
    app.doc.querySelector('.b3')!.click()
    expect(out.textContent).toBe('Bob:30:profile')
    // Mutating detachedRef did not overwrite Bob:30 or trigger extra DOM write
    expect(out.textWriteCount).toBe(writesBeforeReplace + 1)
  })

  it('04-05. array mutators (push/splice/reverse/sort), direct index write, and .length truncation', async () => {
    const sfc = `<script setup lang="ts">
const list = ref(['b', 'a'])
function step1() { list.value.push('c'); list.value.sort() }
function step2() { list.value[1] = 'Z'; list.value.reverse() }
function step3() { list.value.length = 1 }
</script>
<template>
  <p class="out">{{ list.join('-') }}</p>
  <button class="s1" @click="step1">1</button>
  <button class="s2" @click="step2">2</button>
  <button class="s3" @click="step3">3</button>
</template>`

    const app = await mountCompiledSfc(sfc)
    expect(app.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const out = app.doc.querySelector('.out')!
    app.doc.querySelector('.s1')!.click()
    expect(out.textContent).toBe('a-b-c')
    app.doc.querySelector('.s2')!.click()
    expect(out.textContent).toBe('c-Z-a')
    app.doc.querySelector('.s3')!.click()
    expect(out.textContent).toBe('c')
  })

  it('06-07. Map & Set deep proxy mutations, nested entry writes, same-key value swap, and duplicate Set.add no-op', async () => {
    const sfc = `<script setup lang="ts">
const map = ref(new Map<string, { n: number }>([['a', { n: 1 }]]))
const set = ref(new Set<{ tag: string }>([{ tag: 'x' }]))
function mutateNested() {
  map.value.get('a')!.n += 4
  for (const item of set.value) item.tag = 'X!'
}
function sameKeySwap() {
  map.value.set('a', { n: 99 })
}
function addSetAndDup() {
  const first = [...set.value][0]!
  set.value.add(first) // duplicate proxy add -> no-op
  set.value.add({ tag: 'y' })
}
</script>
<template>
  <p class="out">{{ map.size }}:{{ map.get('a')?.n }}|{{ set.size }}:{{ [...set].map((i) => i.tag).join(',') }}</p>
  <button class="m1" @click="mutateNested">1</button>
  <button class="m2" @click="sameKeySwap">2</button>
  <button class="m3" @click="addSetAndDup">3</button>
</template>`

    const app = await mountCompiledSfc(sfc)
    expect(app.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const out = app.doc.querySelector('.out')!
    expect(out.textContent).toBe('1:1|1:x')

    app.doc.querySelector('.m1')!.click()
    expect(out.textContent).toBe('1:5|1:X!')

    app.doc.querySelector('.m2')!.click()
    expect(out.textContent).toBe('1:99|1:X!')

    app.doc.querySelector('.m3')!.click()
    expect(out.textContent).toBe('1:99|2:X!,y')
  })

  it('08-14. proxy alias, ref alias/arg/container escapes, helper computed, early-exit write, and non-proxied built-ins', async () => {
    const sfc = `<script setup lang="ts">
import { type Ref, ref, computed } from 'vite-plugin-vue-static'

const items = ref(['p'])
const count = ref(1)
const countAlias = count
const holder = { count }
const stamp = ref(new Date(0))
const frozen = ref(Object.freeze({ label: 'v1' }))

function helperInc(r: Ref<number>) { r.value += 10 }
function readCount() { return holder.count.value }
const viaHelper = computed(() => readCount() * 2)

function runAll() {
  const localArr = items.value
  localArr.push('q')
  countAlias.value += 1
  helperInc(count)
  stamp.value = new Date(1000)
  frozen.value = Object.freeze({ label: 'v2' })
  if (++count.value > 0) return
  count.value = -999
}
</script>
<template>
  <p class="out">{{ items.join(',') }}|{{ count }}|{{ viaHelper }}|{{ stamp.getTime() }}|{{ frozen.label }}</p>
  <button class="go" @click="runAll">go</button>
</template>`

    const app = await mountCompiledSfc(sfc)
    expect(app.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    expect(app.doc.querySelector('.out')!.textContent).toBe('p|1|2|0|v1')

    app.doc.querySelector('.go')!.click()
    expect(app.doc.querySelector('.out')!.textContent).toBe('p,q|13|26|1000|v2')
  })

  it('Item 05: syncs prerendered DOM when top-level script mutates state, while skipping DOM creation when unmutated', async () => {
    const mutatedSfc = `<script setup lang="ts">
const items = ref([1, 2])
items.value.push(3)
const open = ref(false)
open.value = true
</script>
<template>
  <div v-if="open" class="banner">OPEN</div>
  <ul><li v-for="n in items">{{ n }}</li></ul>
</template>`

    const mutated = await mountCompiledSfc(mutatedSfc)
    // Prerender HTML had initial [1, 2] and closed v-if, but post-init DOM immediately synced to [1, 2, 3] and OPEN!
    expect(mutated.html).not.toContain('OPEN')
    expect(mutated.doc.querySelector('.banner')!.textContent).toBe('OPEN')
    expect(mutated.doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['1', '2', '3'])

    const cleanSfc = `<script setup lang="ts">
const items = ref([1, 2])
function add() { items.value.push(3) }
</script>
<template>
  <ul><li v-for="n in items">{{ n }}</li></ul>
  <button class="add" @click="add">+</button>
</template>`

    const clean = await mountCompiledSfc(cleanSfc)
    expect(clean.doc.createElementCalls).toBe(0)
    clean.doc.querySelector('.add')!.click()
    expect(clean.doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['1', '2', '3'])
  })

  it('Item 09: coalesces consecutive 0 B ref writes in the same sync block while flushing before sync DOM reads and async boundaries', async () => {
    const observed: string[] = []
    const sfc = `<script setup lang="ts">
const a = ref(0)
const outRef = useTemplateRef<HTMLElement>('out')

function batchWrite() {
  a.value = 1
  a.value = 2
  a.value += 3
}

async function writeThenReadAndAwait() {
  a.value = 10
  a.value = 20
  observed.push('sync:' + (outRef.value?.textContent ?? ''))
  await Promise.resolve()
  a.value = 30
}
</script>
<template>
  <span ref="out" class="out">{{ a }}</span>
  <button class="b-batch" @click="batchWrite">batch</button>
  <button class="b-read" @click="writeThenReadAndAwait">read</button>
</template>`

    const app = await mountCompiledSfc(sfc, '/src/Coalesce.vue', { observed })
    expect(app.npmImports).toEqual([])

    // batchWrite has 3 consecutive writes to `a` -> coalesced into a single `updateA()` call!
    const batchBody = /function batchWrite\(\) \{([\s\S]*?)\n\}/.exec(app.js)?.[1] ?? ''
    expect(batchBody.match(/updateA\(\)/g)).toHaveLength(1)

    const out = app.doc.querySelector('.out')!
    const writesBefore = out.textWriteCount
    app.doc.querySelector('.b-batch')!.click()
    expect(out.textContent).toBe('5')
    expect(out.textWriteCount).toBe(writesBefore + 1)

    // writeThenReadAndAwait flushes before reading outRef.value.textContent, and flushes again after await!
    app.doc.querySelector('.b-read')!.click()
    expect(observed).toEqual(['sync:20'])
    await Promise.resolve()
    expect(out.textContent).toBe('30')
  })

  it('preserves top-level static object identity across Map/Set/Array refs and reactive template lookups (#24)', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const k = { key: 'main' }
const opt = { id: 1 }
const map = ref(new Map([[k, { count: 5 }]]))
const set = ref(new Set([opt]))
const list = ref([opt])
function inc() {
  const entry = map.value.get(k)
  if (entry) entry.count++
}
</script>
<template>
  <div id="out">{{ map.get(k)?.count }}|{{ set.has(opt) }}|{{ list.includes(opt) }}</div>
  <button class="inc" @click="inc">+</button>
</template>`

    const app = await mountCompiledSfc(sfc, '/src/StaticKeyIdentity.vue')
    expect(app.html).toContain('>5</span>')
    expect(app.js).not.toContain('get(({')
    expect(app.doc.querySelector('#out')!.textContent).toBe('5|true|true')

    app.doc.querySelector('.inc')!.click()
    expect(app.doc.querySelector('#out')!.textContent).toBe('6|true|true')
  })

  it('adopts formatted multi-line prerendered text nodes without overwriting sibling elements and handles bare <template>', async () => {
    const sfc = `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const open = ref(true)
const name = ref('Ada')
const count = ref(1)
watch(open, () => {})
function bump() {
  name.value = 'Grace'
  count.value++
}
</script>
<template>
  <div v-if="open" class="box">
    <span class="tag">ID</span>
    Hello {{ name }}
    <p><template><em class="cnt">{{ count }}</em></template></p>
  </div>
  <button class="go" @click="bump">go</button>
</template>`

    const app = await mountCompiledSfc(sfc)
    expect(app.doc.querySelector('.tag')?.textContent).toBe('ID')
    expect(app.doc.querySelector('.cnt')?.textContent).toBe('1')
    app.doc.querySelector('.go')!.click()
    expect(app.doc.querySelector('.tag')?.textContent).toBe('ID')
    expect(app.doc.querySelector('.box')?.textContent).toContain('Hello Grace')
    expect(app.doc.querySelector('.cnt')?.textContent).toBe('2')
  })

  it('falls back to signal runtime on non-null assertion ref escape and syncs deep mutations on ref<Obj | null>(null) props', async () => {
    const escapeSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
function makeTags() { return ['ts'] }
const tags = ref(makeTags())
function addTag() {
  const list = tags.value!
  list.push('vue')
}
</script>
<template>
  <span class="len">{{ tags.length }}</span>
  <button class="add" @click="addTag">+</button>
</template>`

    const escApp = await mountCompiledSfc(escapeSfc)
    expect(escApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    escApp.doc.querySelector('.add')!.click()
    expect(escApp.doc.querySelector('.len')!.textContent).toBe('2')

    const nullInitPropApp = await mountCompiledPage({
      '/src/components/UserCard.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
const { user } = defineProps<{ user: { name: string } | null }>()
watch(() => user, () => {})
</script><template><span class="u">{{ user ? user.name : 'none' }}</span></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import UserCard from '../components/UserCard.vue'
const user = ref<{ name: string } | null>(null)
watch(user, () => {})
function loadAndEdit() {
  if (!user.value) user.value = { name: 'Ada' }
  else user.value.name = 'Grace'
}
</script><template><UserCard :user="user" /><button class="step" @click="loadAndEdit">s</button></template>`,
    })
    expect(nullInitPropApp.doc.querySelector('.u')!.textContent).toBe('none')
    nullInitPropApp.doc.querySelector('.step')!.click()
    expect(nullInitPropApp.doc.querySelector('.u')!.textContent).toBe('Ada')
    nullInitPropApp.doc.querySelector('.step')!.click()
    expect(nullInitPropApp.doc.querySelector('.u')!.textContent).toBe('Grace')
  })

  it('avoids v-for loop variable capture, preserves dynamic v-bind fallthrough attrs, and supports scoped slot :prop shorthand', async () => {
    const childSfc = `<script setup lang="ts">
const { groupName, items } = defineProps<{ groupName: string; items: string[] }>()
</script>
<template>
  <section class="grp">
    <slot :title="groupName" />
    <ul>
      <li v-for="item in items" class="row">{{ groupName }}:{{ item }}</li>
    </ul>
  </section>
</template>`
    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import GroupList from '../components/GroupList.vue'
const groups = ref([{ id: 'g1', title: 'Core', tags: ['ast', 'dom'], extra: { 'data-tier': 'pro' } }])
</script>
<template>
  <div>
    <GroupList
      v-for="item in groups"
      :key="item.id"
      :group-name="item.title"
      :items="item.tags"
      v-bind="item.extra"
      #default="{ title }"
    >
      <h4 class="hdr" :title>{{ title }}</h4>
    </GroupList>
  </div>
</template>`
    const app = await mountCompiledPage({
      '/src/components/GroupList.vue': childSfc,
      '/src/pages/index.vue': pageSfc,
    })
    expect(app.doc.querySelector('.grp')?.getAttribute('data-tier')).toBe('pro')
    expect(app.doc.querySelector('.hdr')?.getAttribute('title')).toBe('Core')
    expect(app.doc.querySelectorAll('.row').map((r) => r.textContent)).toEqual([
      'Core:ast',
      'Core:dom',
    ])
  })
})
