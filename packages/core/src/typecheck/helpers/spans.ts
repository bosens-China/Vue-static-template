import type { VirtualTsSpan } from '../types.js'

interface RankedSpan {
  readonly span: VirtualTsSpan
  readonly rank: number
  readonly isExact: boolean
  readonly index: number
}

class SpanMinHeap {
  private readonly items: RankedSpan[] = []

  get size(): number {
    return this.items.length
  }

  peek(): RankedSpan | undefined {
    return this.items[0]
  }

  push(item: RankedSpan): void {
    const arr = this.items
    let idx = arr.length
    arr.push(item)
    while (idx > 0) {
      const parent = (idx - 1) >> 1
      if (arr[parent]!.rank <= arr[idx]!.rank) break
      const tmp = arr[parent]!
      arr[parent] = arr[idx]!
      arr[idx] = tmp
      idx = parent
    }
  }

  pop(): RankedSpan | undefined {
    const arr = this.items
    if (arr.length === 0) return undefined
    const top = arr[0]!
    const last = arr.pop()!
    if (arr.length > 0) {
      arr[0] = last
      let idx = 0
      const len = arr.length
      while (true) {
        const left = (idx << 1) + 1
        const right = left + 1
        let smallest = idx
        if (left < len && arr[left]!.rank < arr[smallest]!.rank) smallest = left
        if (right < len && arr[right]!.rank < arr[smallest]!.rank) smallest = right
        if (smallest === idx) break
        const tmp = arr[idx]!
        arr[idx] = arr[smallest]!
        arr[smallest] = tmp
        idx = smallest
      }
    }
    return top
  }
}

function isValidSpan(span: VirtualTsSpan): boolean {
  return (
    Number.isFinite(span.start) &&
    Number.isFinite(span.end) &&
    Number.isFinite(span.origStart) &&
    Number.isFinite(span.origEnd) &&
    span.start >= 0 &&
    span.origStart >= 0 &&
    span.end > span.start &&
    span.origEnd > span.origStart
  )
}

function comparePriority(
  a: { span: VirtualTsSpan; isExact: boolean; index: number },
  b: { span: VirtualTsSpan; isExact: boolean; index: number },
): number {
  const lenDiff = a.span.end - a.span.start - (b.span.end - b.span.start)
  if (lenDiff !== 0) return lenDiff
  const exactDiff = (b.isExact ? 1 : 0) - (a.isExact ? 1 : 0)
  if (exactDiff !== 0) return exactDiff
  const origLenDiff = a.span.origEnd - a.span.origStart - (b.span.origEnd - b.span.origStart)
  if (origLenDiff !== 0) return origLenDiff
  const startDiff = a.span.start - b.span.start
  if (startDiff !== 0) return startDiff
  return a.index - b.index
}

/**
 * Normalizes raw virtual TS spans into strictly ordered, non-overlapping spans
 * matching TypeScript Content Mapper invariants:
 * - Every span has `0 <= start < end` and `0 <= origStart < origEnd`.
 * - Strictly sorted by `start` ascending with `prev.end <= next.start`.
 * - Overlapping or nested spans prefer the narrowest/innermost span while
 *   splitting outer spans cleanly around inner holes (preserving exact 1:1
 *   original slices when lengths match, or preserving the outer original span
 *   as an atom range for synthetic wrappers).
 *
 * @internal
 */
export function normalizeVirtualTsSpans(spans: readonly VirtualTsSpan[]): VirtualTsSpan[] {
  const valid: Array<{ span: VirtualTsSpan; isExact: boolean; index: number }> = []
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i]!
    if (!isValidSpan(span)) continue
    valid.push({
      span,
      isExact:
        span.exact === false ? false : span.end - span.start === span.origEnd - span.origStart,
      index: i,
    })
  }
  if (valid.length === 0) return []
  if (valid.length === 1) {
    const entry = valid[0]!
    const s = entry.span
    return [
      {
        start: s.start,
        end: s.end,
        origStart: s.origStart,
        origEnd: s.origEnd,
        kind: s.kind,
        ...(s.exact !== undefined ? { exact: entry.isExact } : {}),
      },
    ]
  }

  // Assign deterministic priority ranks (0 = highest priority / narrowest).
  valid.sort(comparePriority)
  const ranked: RankedSpan[] = valid.map((entry, rank) => ({
    span: entry.span,
    rank,
    isExact: entry.isExact,
    index: entry.index,
  }))

  // Collect sorted unique virtual boundary coordinates.
  const rawCoords: number[] = new Array(ranked.length * 2)
  for (let i = 0; i < ranked.length; i++) {
    const s = ranked[i]!.span
    rawCoords[i * 2] = s.start
    rawCoords[i * 2 + 1] = s.end
  }
  rawCoords.sort((a, b) => a - b)
  const coords: number[] = [rawCoords[0]!]
  for (let i = 1; i < rawCoords.length; i++) {
    const c = rawCoords[i]!
    if (c !== coords[coords.length - 1]) coords.push(c)
  }

  // Feed spans into a min-heap ordered by start offset.
  ranked.sort((a, b) => a.span.start - b.span.start || a.rank - b.rank)
  const heap = new SpanMinHeap()
  const out: VirtualTsSpan[] = []
  let lastOwner: RankedSpan | null = null
  let nextIdx = 0

  for (let i = 0; i < coords.length - 1; i++) {
    const segStart = coords[i]!
    const segEnd = coords[i + 1]!

    while (nextIdx < ranked.length && ranked[nextIdx]!.span.start <= segStart) {
      heap.push(ranked[nextIdx]!)
      nextIdx++
    }
    while (heap.size > 0 && heap.peek()!.span.end <= segStart) {
      heap.pop()
    }

    const owner = heap.peek()
    if (!owner) {
      lastOwner = null
      continue
    }

    const prev = out[out.length - 1]
    if (prev && lastOwner === owner && prev.end === segStart) {
      prev.end = segEnd
      if (owner.isExact) {
        prev.origEnd = owner.span.origStart + (segEnd - owner.span.start)
      }
      continue
    }

    const origStart = owner.isExact
      ? owner.span.origStart + (segStart - owner.span.start)
      : owner.span.origStart
    const origEnd = owner.isExact
      ? owner.span.origStart + (segEnd - owner.span.start)
      : owner.span.origEnd

    out.push({
      start: segStart,
      end: segEnd,
      origStart,
      origEnd,
      kind: owner.span.kind,
      ...(owner.span.exact !== undefined ? { exact: owner.isExact } : {}),
    })
    lastOwner = owner
  }

  return out
}
