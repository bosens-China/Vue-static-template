import { describe, expect, it } from 'vitest'
import {
  generateVirtualTsForSfc,
  mapVirtualOffsetToSfc,
  normalizeVirtualTsSpans,
  type VirtualTsSpan,
} from '../../src/index.js'

function assertContentMapperInvariants(spans: readonly VirtualTsSpan[]): void {
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i]!
    expect(s.start).toBeGreaterThanOrEqual(0)
    expect(s.origStart).toBeGreaterThanOrEqual(0)
    expect(s.end).toBeGreaterThan(s.start)
    expect(s.origEnd).toBeGreaterThan(s.origStart)
    if (i > 0) {
      expect(spans[i - 1]!.end).toBeLessThanOrEqual(s.start)
    }
  }
}

describe('normalizeVirtualTsSpans', () => {
  it('filters out empty, zero-width, negative, inverted, and non-finite spans', () => {
    const raw: VirtualTsSpan[] = [
      { start: 0, end: 0, origStart: 0, origEnd: 5, kind: 'template' },
      { start: 5, end: 10, origStart: 10, origEnd: 10, kind: 'template' },
      { start: -1, end: 5, origStart: 0, origEnd: 6, kind: 'script' },
      { start: 10, end: 5, origStart: 0, origEnd: 5, kind: 'script' },
      { start: 2, end: 6, origStart: 8, origEnd: 4, kind: 'template' },
      { start: Number.NaN, end: 5, origStart: 0, origEnd: 5, kind: 'template' },
      { start: 20, end: 25, origStart: 100, origEnd: 105, kind: 'script' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([{ start: 20, end: 25, origStart: 100, origEnd: 105, kind: 'script' }])
    assertContentMapperInvariants(out)
  })

  it('prefers innermost narrowest spans and splits 1:1 outer spans cleanly around inner holes', () => {
    const raw: VirtualTsSpan[] = [
      { start: 10, end: 30, origStart: 100, origEnd: 120, kind: 'template' },
      { start: 15, end: 20, origStart: 200, origEnd: 205, kind: 'template' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([
      { start: 10, end: 15, origStart: 100, origEnd: 105, kind: 'template' },
      { start: 15, end: 20, origStart: 200, origEnd: 205, kind: 'template' },
      { start: 20, end: 30, origStart: 110, origEnd: 120, kind: 'template' },
    ])
    assertContentMapperInvariants(out)
  })

  it('splits non-1:1 synthetic outer wrappers around inner spans while keeping outer atom range', () => {
    const raw: VirtualTsSpan[] = [
      { start: 0, end: 50, origStart: 200, origEnd: 224, kind: 'template' },
      { start: 35, end: 41, origStart: 215, origEnd: 221, kind: 'template' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([
      { start: 0, end: 35, origStart: 200, origEnd: 224, kind: 'template' },
      { start: 35, end: 41, origStart: 215, origEnd: 221, kind: 'template' },
      { start: 41, end: 50, origStart: 200, origEnd: 224, kind: 'template' },
    ])
    assertContentMapperInvariants(out)
  })

  it('resolves partial overlaps in favor of the narrower span', () => {
    const raw: VirtualTsSpan[] = [
      { start: 0, end: 20, origStart: 100, origEnd: 120, kind: 'script' },
      { start: 12, end: 22, origStart: 300, origEnd: 310, kind: 'template' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([
      { start: 0, end: 12, origStart: 100, origEnd: 112, kind: 'script' },
      { start: 12, end: 22, origStart: 300, origEnd: 310, kind: 'template' },
    ])
    assertContentMapperInvariants(out)
  })

  it('deduplicates identical ranges, preferring 1:1 exact matches over synthetic atoms', () => {
    const raw: VirtualTsSpan[] = [
      { start: 10, end: 20, origStart: 50, origEnd: 80, kind: 'template' },
      { start: 10, end: 20, origStart: 100, origEnd: 110, kind: 'template' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([{ start: 10, end: 20, origStart: 100, origEnd: 110, kind: 'template' }])
    assertContentMapperInvariants(out)
  })

  it('sorts out-of-order inputs and merges contiguous intervals owned by the same span', () => {
    const raw: VirtualTsSpan[] = [
      { start: 50, end: 60, origStart: 500, origEnd: 510, kind: 'template' },
      { start: 10, end: 20, origStart: 100, origEnd: 110, kind: 'script' },
      { start: 0, end: 40, origStart: 0, origEnd: 40, kind: 'script' },
      { start: 12, end: 32, origStart: 200, origEnd: 220, kind: 'template' },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([
      { start: 0, end: 10, origStart: 0, origEnd: 10, kind: 'script' },
      { start: 10, end: 20, origStart: 100, origEnd: 110, kind: 'script' },
      { start: 20, end: 32, origStart: 208, origEnd: 220, kind: 'template' },
      { start: 32, end: 40, origStart: 32, origEnd: 40, kind: 'script' },
      { start: 50, end: 60, origStart: 500, origEnd: 510, kind: 'template' },
    ])
    assertContentMapperInvariants(out)
  })

  it('guarantees monotonic non-overlapping spans directly from generateVirtualTsForSfc', () => {
    const source = `<script setup lang="ts">
import ChildCard from './ChildCard.vue'
const props = defineProps<{ title: string; count: number }>()
const items = [{ id: 'a', label: 'A' }]
</script>
<template>
  <section>
    <ChildCard
      :title="props.title"
      :count="props.count"
      data-id="hero"
    >
      <template #default="{ row }">
        <slot name="item" :row="row" :extra="items[0]" />
      </template>
    </ChildCard>
  </section>
</template>
`
    const res = generateVirtualTsForSfc(source, '/app/Page.vue')
    expect(res.spans.length).toBeGreaterThan(0)
    assertContentMapperInvariants(res.spans)

    // Verify mapping at exact start of `props.count` hits the inner expression, not the outer wrapper
    const lines = res.code.split('\n')
    const callLineIdx = lines.findIndex((l) => l.includes('__vstRenderComp(ChildCard)'))
    expect(callLineIdx).toBeGreaterThan(-1)
    const callLine = lines[callLineIdx]!
    const exprCol = callLine.indexOf('props.count') + 1
    const mapped = mapVirtualOffsetToSfc(source, res.code, res.spans, callLineIdx + 1, exprCol)
    expect(mapped).not.toBeNull()
    const sfcLine = source.split('\n')[mapped!.line - 1]!
    expect(sfcLine.slice(mapped!.column - 1)).toMatch(/^props\.count/)
  })

  it('respects explicit exact: false even when virtual and original lengths coincide', () => {
    const raw: VirtualTsSpan[] = [
      { start: 0, end: 26, origStart: 100, origEnd: 126, kind: 'template', exact: false },
      { start: 16, end: 20, origStart: 101, origEnd: 105, kind: 'template', exact: true },
    ]
    const out = normalizeVirtualTsSpans(raw)
    expect(out).toEqual([
      { start: 0, end: 16, origStart: 100, origEnd: 126, kind: 'template', exact: false },
      { start: 16, end: 20, origStart: 101, origEnd: 105, kind: 'template', exact: true },
      { start: 20, end: 26, origStart: 100, origEnd: 126, kind: 'template', exact: false },
    ])
    assertContentMapperInvariants(out)
  })

  it('maps missing-prop diagnostics on 26-char <Card> wrapper to opening <Card>, not </Card>', () => {
    const source = `<script setup lang="ts">
import Card from './Card.vue'
</script>
<template>
  <Card>
    <b>12</b>
  </Card>
</template>
`
    // Confirm the exact 26-char coincidence: `<Card>\n    <b>12</b>\n  </Card>` -> adjust to exact 26 chars.
    const exact26 = `<script setup lang="ts">
import Card from './Card.vue'
</script>
<template>
<Card>
  <b>12</b>
</Card>
</template>
`
    const cardStart = exact26.indexOf('<Card>')
    const cardEnd = exact26.indexOf('</Card>') + '</Card>'.length
    expect(cardEnd - cardStart).toBe(26)

    const res = generateVirtualTsForSfc(exact26, '/app/Page.vue', { tolerant: true })
    assertContentMapperInvariants(res.spans)

    const lines = res.code.split('\n')
    const callLineIdx = lines.findIndex((l) => l.includes('__vstRenderComp(Card)({ })'))
    expect(callLineIdx).toBeGreaterThan(-1)
    const callLine = lines[callLineIdx]!
    const propsCol = callLine.indexOf('{ }') + 1

    const mapped = mapVirtualOffsetToSfc(exact26, res.code, res.spans, callLineIdx + 1, propsCol)
    expect(mapped).not.toBeNull()
    expect(mapped!.line).toBe(5)
    expect(exact26.split('\n')[mapped!.line - 1]!.trim()).toBe('<Card>')

    // Also verify the trailing segment keeps the full outer atom range [cardStart, cardEnd),
    // never slicing into `</Card>` on line 7.
    const callStart = res.code.indexOf('__vstRenderComp(Card)({ })')
    const trailingSeg = res.spans.find((s) => s.start === callStart + 20)
    expect(trailingSeg).toBeDefined()
    expect(trailingSeg!.origStart).toBe(cardStart)
    expect(trailingSeg!.origEnd).toBe(cardEnd)
    expect(trailingSeg!.exact).toBe(false)

    // Sanity check the indented variant as well.
    const indented = generateVirtualTsForSfc(source, '/app/Page.vue', { tolerant: true })
    assertContentMapperInvariants(indented.spans)
  })
})
