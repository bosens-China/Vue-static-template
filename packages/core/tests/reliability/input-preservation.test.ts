import { describe, expect, it } from 'vitest'
import { forceSignalSfc, mountCompiledPage, mountCompiledSfc } from './helpers/compile-runner.js'

describe('Items 06 & 07: 6 Form Input Layouts — DOM Node Identity, Typed Text, Focus & Cursor Survival', () => {
  it('Layouts 1 & 2: sibling reactive bindings and v-show preserve <input> node, typed text, focus, and cursor', async () => {
    const sfc = `<script setup lang="ts">
const count = ref(0)
const open = ref(true)
function inc() { count.value++ }
function toggle() { open.value = !open.value }
</script>
<template>
  <section :data-count="count">
    <input class="plain-in" placeholder="plain" />
    <span class="c1">{{ count }}</span>
    <div class="panel" v-show="open">
      <input class="show-in" placeholder="in-show" />
      <span class="c2">{{ count }}</span>
    </div>
    <button class="inc" @click="inc">+</button>
    <button class="tog" @click="toggle">t</button>
  </section>
</template>`

    for (const src of [sfc, forceSignalSfc(sfc)]) {
      const { doc } = await mountCompiledSfc(src)
      const plainIn = doc.querySelector('.plain-in')!
      const showIn = doc.querySelector('.show-in')!

      plainIn.typeInput('未绑定输入', 3)
      showIn.focus()
      showIn.typeInput('面板草稿', 2)

      doc.querySelector('.inc')!.click()
      doc.querySelector('.tog')!.click()
      doc.querySelector('.tog')!.click()

      expect(doc.querySelector('.plain-in')).toBe(plainIn)
      expect(doc.querySelector('.show-in')).toBe(showIn)
      expect(plainIn.value).toBe('未绑定输入')
      expect(plainIn.selectionStart).toBe(3)
      expect(showIn.value).toBe('面板草稿')
      expect(showIn.selectionStart).toBe(2)
      expect(doc.activeElement).toBe(showIn)
      expect(doc.querySelector('.c2')!.textContent).toBe('1')
    }
  })

  it('Layout 3: dynamic v-if with uncontrolled <input> survives inner updates and same-branch condition updates', async () => {
    const sfc = `<script setup lang="ts">
const score = ref(1)
const count = ref(10)
function bumpInner() { count.value++ }
function bumpCondSameBranch() { score.value++ }
function closeBranch() { score.value = 0 }
function reopenBranch() { score.value = 2 }
</script>
<template>
  <div>
    <div v-if="score > 0" class="branch">
      <input class="note" placeholder="type here" />
      <span class="val" :data-c="count">{{ count }}</span>
    </div>
    <p v-else class="closed">closed</p>
    <button class="bi" @click="bumpInner">+inner</button>
    <button class="bc" @click="bumpCondSameBranch">+cond</button>
    <button class="cl" @click="closeBranch">close</button>
    <button class="op" @click="reopenBranch">open</button>
  </div>
</template>`

    for (const src of [sfc, forceSignalSfc(sfc)]) {
      const { doc } = await mountCompiledSfc(src)
      const initialInput = doc.querySelector('.note')!
      initialInput.focus()
      initialInput.typeInput('中文草稿ABC', 4)

      // Inner dep update (`count`) must NOT rebuild branch or touch sibling input
      doc.querySelector('.bi')!.click()
      expect(doc.querySelector('.note')).toBe(initialInput)
      expect(doc.activeElement).toBe(initialInput)
      expect(initialInput.value).toBe('中文草稿ABC')
      expect(initialInput.selectionStart).toBe(4)
      expect(doc.querySelector('.val')!.textContent).toBe('11')
      expect(doc.querySelector('.val')!.getAttribute('data-c')).toBe('11')

      // Condition dep update (`score: 1 -> 2`) keeps winning branch 0: zero rebuild!
      doc.querySelector('.bc')!.click()
      expect(doc.querySelector('.note')).toBe(initialInput)
      expect(doc.activeElement).toBe(initialInput)
      expect(initialInput.value).toBe('中文草稿ABC')
      expect(initialInput.selectionStart).toBe(4)

      // Switching branch (`score: 2 -> 0 -> 2`) unmounts and mounts fresh branch with latest count
      doc.querySelector('.cl')!.click()
      expect(doc.querySelector('.note')).toBeNull()
      expect(doc.querySelector('.closed')!.textContent).toBe('closed')

      doc.querySelector('.bi')!.click() // count becomes 12 while unmounted
      doc.querySelector('.op')!.click()
      const remountedInput = doc.querySelector('.note')!
      expect(remountedInput).not.toBe(initialInput)
      expect(remountedInput.value).toBe('')
      expect(doc.querySelector('.val')!.textContent).toBe('12')
    }
  })

  it('Layout 4: dynamic v-if with controlled v-model <input> preserves focus and mid-text cursor without redundant .value writes', async () => {
    const sfc = `<script setup lang="ts">
const open = ref(true)
const draft = ref('初始')
const count = ref(0)
function inc() { count.value++ }
</script>
<template>
  <div>
    <section v-if="open">
      <input class="vm-in" v-model="draft" />
      <output class="preview">{{ draft }}#{{ count }}</output>
    </section>
    <button class="inc" @click="inc">+</button>
  </div>
</template>`

    for (const src of [sfc, forceSignalSfc(sfc)]) {
      const { doc } = await mountCompiledSfc(src)
      const vmIn = doc.querySelector('.vm-in')!
      vmIn.focus()
      const writesBefore = vmIn.valueWriteCount

      // User types in the middle of Chinese text (cursor at index 2)
      vmIn.typeInput('你好世界', 2)
      expect(doc.querySelector('.preview')!.textContent).toBe('你好世界#0')
      expect(vmIn.valueWriteCount).toBe(writesBefore)
      expect(vmIn.selectionStart).toBe(2)
      expect(doc.activeElement).toBe(vmIn)

      // Updating sibling inner ref `count` keeps exact same input node, focus, and cursor index 2
      doc.querySelector('.inc')!.click()
      expect(doc.querySelector('.vm-in')).toBe(vmIn)
      expect(doc.activeElement).toBe(vmIn)
      expect(vmIn.selectionStart).toBe(2)
      expect(doc.querySelector('.preview')!.textContent).toBe('你好世界#1')
    }
  })

  it('Layout 5: keyed dynamic v-for reuses row DOM nodes, preserves active focus/IME cursor across list edits, avoids stale closures, and warns on duplicate keys', async () => {
    const picked: string[] = []
    const externalRawInit = [
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
      { id: 'c', name: 'Gamma' },
    ]
    let capturedProxy: unknown = null
    const captureProxy = (proxy: unknown) => {
      capturedProxy = proxy
    }

    const sfc = `<script setup lang="ts">
interface Item { id: string; name: string }
const items = ref<Item[]>(externalRawInit)
const suffix = ref('!')
captureProxy(items.value)

function pick(item: Item, idx: number) {
  picked.push(idx + ':' + item.id + ':' + item.name)
}
function checkIdentity() {
  captureProxy(items.value)
}
function setSuffix() { suffix.value = '?' }
function headTailEdit() {
  items.value.unshift({ id: 'head', name: 'Head' })
  items.value.push({ id: 'tail', name: 'Tail' })
}
function middleInsertAndDelete() {
  items.value.splice(1, 1) // delete 'a'
  items.value.splice(2, 0, { id: 'mid', name: 'Mid' })
}
function reverseRows() { items.value.reverse() }
function replaceSameKey() {
  const idx = items.value.findIndex((x) => x.id === 'b')
  if (idx >= 0) items.value[idx] = { id: 'b', name: 'BetaSwapped' }
}
function pushDuplicateKey() {
  items.value.push({ id: 'b', name: 'DupB' })
}
function clearAll() { items.value = [] }
</script>
<template>
  <div>
    <ul>
      <li v-for="(item, idx) in items" :key="item.id" class="row" :data-id="item.id">
        <input class="row-in" v-model="item.name" />
        <span class="lbl">{{ idx }}:{{ item.name }}{{ suffix }}</span>
        <button class="pick" @click="pick(item, idx)">Pick</button>
      </li>
    </ul>
    <button class="b-suf" @click="setSuffix">suf</button>
    <button class="b-ht" @click="headTailEdit">ht</button>
    <button class="b-mid" @click="middleInsertAndDelete">mid</button>
    <button class="b-rev" @click="reverseRows">rev</button>
    <button class="b-rep" @click="replaceSameKey">rep</button>
    <button class="b-dup" @click="pushDuplicateKey">dup</button>
    <button class="b-clr" @click="clearAll">clr</button>
    <button class="b-chk" @click="checkIdentity">chk</button>
  </div>
</template>`

    const app = await mountCompiledSfc(sfc, '/src/KeyedList.vue', {
      picked,
      externalRawInit,
      captureProxy,
    })
    const { doc } = app

    // 1. Prerendered non-interactive keyed list adopts existing DOM rows with 0 createElement calls
    const preApp = await mountCompiledSfc(
      `<script setup lang="ts">
const rows = ref([{ id: '1', t: 'A' }, { id: '2', t: 'B' }])
function pushRow() { rows.value.push({ id: '3', t: 'C' }) }
</script><template><ul><li v-for="r in rows" :key="r.id" class="pr">{{ r.t }}</li></ul><button class="pb" @click="pushRow">+</button></template>`,
    )
    expect(preApp.doc.createElementCalls).toBe(0)
    const preRow1 = preApp.doc.querySelectorAll('.pr')[1]!
    preApp.doc.querySelector('.pb')!.click()
    expect(preApp.doc.querySelectorAll('.pr')[1]).toBe(preRow1)

    const initialRows = doc.querySelectorAll('.row')
    const rowB = initialRows[1]!
    const inputB = rowB.querySelector('.row-in')!
    const initialProxy = capturedProxy
    const initialItemBObj = externalRawInit[1]!

    // 2. Focus row 'b' input and type continuous Chinese with mid-string cursor
    inputB.focus()
    inputB.typeInput('连续中文输入', 3)
    expect(rowB.querySelector('.lbl')!.textContent).toBe('1:连续中文输入!')
    expect(doc.activeElement).toBe(inputB)
    expect(inputB.selectionStart).toBe(3)
    // Deep-proxy v-model="item.name" mutates underlying object in place without cloning array or item
    doc.querySelector('.b-chk')!.click()
    expect(capturedProxy).toBe(initialProxy)
    expect(externalRawInit[1]).toBe(initialItemBObj)
    expect(initialItemBObj.name).toBe('连续中文输入')

    // 3. External dep update + head/tail insert + middle insert/delete: stationary rowB has 0 DOM moves & keeps focus!
    doc.querySelector('.b-suf')!.click()
    doc.querySelector('.b-ht')!.click()
    doc.querySelector('.b-mid')!.click()

    expect(doc.querySelector('[data-id="b"]')).toBe(rowB)
    expect(rowB.querySelector('.row-in')).toBe(inputB)
    expect(rowB.domMoveCount).toBe(0)
    expect(doc.activeElement).toBe(inputB)
    expect(inputB.value).toBe('连续中文输入')
    expect(inputB.selectionStart).toBe(3)
    expect(rowB.querySelector('.lbl')!.textContent).toBe('1:连续中文输入?')

    // 4. Reverse reorders existing DOM nodes without recreating rowB/inputB, and event handler sees updated index!
    doc.querySelector('.b-rev')!.click()
    expect(doc.querySelector('[data-id="b"]')).toBe(rowB)
    expect(rowB.querySelector('.row-in')).toBe(inputB)
    rowB.querySelector('.pick')!.click()
    expect(picked).toEqual(['3:b:连续中文输入'])

    // 5. Same-key object swap reuses exact same DOM row & updates input value
    doc.querySelector('.b-rep')!.click()
    expect(doc.querySelector('[data-id="b"]')).toBe(rowB)
    expect(inputB.value).toBe('BetaSwapped')

    // 6. Duplicate key emits clear runtime diagnostic
    doc.querySelector('.b-dup')!.click()
    expect(app.consoleWarnings.some((w) => w.includes('Duplicate v-for :key'))).toBe(true)

    // 7. Clear removes all rows cleanly
    doc.querySelector('.b-clr')!.click()
    expect(doc.querySelectorAll('.row')).toHaveLength(0)
  })

  it('Layout 6: unkeyed dynamic v-for with editable control emits [UNKEYED_EDITABLE_V_FOR] warning', async () => {
    const sfc = `<script setup lang="ts">
const list = ref(['a', 'b'])
function add() { list.value.push('c') }
</script>
<template>
  <ul><li v-for="x in list"><input :value="x" /></li></ul>
  <button class="add" @click="add">+</button>
</template>`

    const app = await mountCompiledPage({ '/src/pages/index.vue': sfc })
    expect(app.warnings.map((w) => w.code)).toContain('UNKEYED_EDITABLE_V_FOR')
    app.doc.querySelector('.add')!.click()
    expect(app.doc.querySelectorAll('input').map((i) => i.value)).toEqual(['a', 'b', 'c'])
  })

  it('nested keyed v-for inside dynamic v-if preserves <input> node identity, focus, and cursor on typing, inner count++, and list push (#24)', async () => {
    const sfc = `<script setup lang="ts">
const open = ref(true)
const count = ref(0)
const items = ref([
  { id: 'x', name: 'First' },
  { id: 'y', name: 'Second' },
])
const tags = ref([{ id: 't1', label: 'Tag1' }])
function bump() { count.value++ }
function addRow() {
  items.value.push({ id: 'z', name: 'Third' })
  tags.value.push({ id: 't2', label: 'Tag2' })
}
function toggle() { open.value = !open.value }
</script>
<template>
  <div>
    <div v-if="open" class="wrap">
      <ul>
        <li v-for="item in items" :key="item.id" class="krow" :data-id="item.id">
          <input class="kin" v-model="item.name" />
          <span class="kmeta">{{ item.name }}:{{ count }}</span>
        </li>
      </ul>
      <h4>Tags</h4>
      <div v-for="tag in tags" :key="tag.id" class="trow">
        <input class="tin" v-model="tag.label" />
      </div>
      <footer>end</footer>
    </div>
    <button class="bump" @click="bump">+count</button>
    <button class="add" @click="addRow">+row</button>
    <button class="tog" @click="toggle">toggle</button>
  </div>
</template>`

    for (const src of [sfc, forceSignalSfc(sfc)]) {
      const { doc } = await mountCompiledSfc(src, '/src/NestedIfKeyedFor.vue')
      const inY = doc.querySelectorAll('.kin')[1]!
      const tagIn = doc.querySelector('.tin')!

      // 1. Typing in nested keyed v-for <input v-model> inside v-if MUST NOT recreate <input> or lose focus/cursor
      inY.focus()
      inY.typeInput('SecondEdited', 6)
      expect(doc.querySelectorAll('.kin')[1]).toBe(inY)
      expect(doc.activeElement).toBe(inY)
      expect(inY.selectionStart).toBe(6)
      expect(doc.querySelectorAll('.kmeta')[1]!.textContent).toBe('SecondEdited:0')

      // 2. Sibling keyed v-for (non-sole child with <h4> and <footer>) also preserves <input> on typing
      tagIn.focus()
      tagIn.typeInput('TagEdited', 3)
      expect(doc.querySelector('.tin')).toBe(tagIn)
      expect(doc.activeElement).toBe(tagIn)
      expect(tagIn.selectionStart).toBe(3)

      // 3. Incrementing count and pushing new rows preserves BOTH existing <input> nodes & active focus/cursor
      inY.focus()
      inY.setSelectionRange(4, 4)
      doc.querySelector('.bump')!.click()
      doc.querySelector('.add')!.click()
      expect(doc.querySelectorAll('.kin')[1]).toBe(inY)
      expect(doc.querySelectorAll('.tin')[0]).toBe(tagIn)
      expect(doc.activeElement).toBe(inY)
      expect(inY.selectionStart).toBe(4)
      expect(doc.querySelectorAll('.kmeta').map((s) => s.textContent)).toEqual([
        'First:1',
        'SecondEdited:1',
        'Third:1',
      ])

      // 4. Unmounting and remounting v-if cleans up and mounts latest state
      doc.querySelector('.tog')!.click()
      expect(doc.querySelector('.wrap')).toBeNull()
      doc.querySelector('.tog')!.click()
      expect(doc.querySelectorAll('.kin')).toHaveLength(3)
      expect(doc.querySelectorAll('.tin')).toHaveLength(2)
    }
  })
})
