import type { VirtualTsSpan } from '@vue-static-template/core'
import {
  SPAN_MAP_KIND,
  type PositionEncoding,
  type SpanMapKind,
  type SpanMapSegment,
} from './protocol.js'

interface NormalizedSegment {
  virtualStart: number
  virtualEnd: number
  originalStart: number
  originalEnd: number
  kind: SpanMapKind
}

interface CandidateSpan {
  virtualStart: number
  virtualEnd: number
  originalStart: number
  originalEnd: number
  order: number
}

function buildUtf16ToUtf8Table(text: string): Uint32Array {
  const table = new Uint32Array(text.length + 1)
  let byteOffset = 0
  for (let i = 0; i < text.length;) {
    table[i] = byteOffset
    const code = text.charCodeAt(i)
    if (code < 0x80) {
      byteOffset += 1
      i += 1
    } else if (code < 0x800) {
      byteOffset += 2
      i += 1
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        table[i + 1] = byteOffset
        byteOffset += 4
        i += 2
        continue
      }
      byteOffset += 3
      i += 1
    } else {
      byteOffset += 3
      i += 1
    }
  }
  table[text.length] = byteOffset
  return table
}

function createOffsetMapper(text: string): ((utf16Offset: number) => number) | null {
  if (Buffer.byteLength(text, 'utf8') === text.length) return null
  const table = buildUtf16ToUtf8Table(text)
  return (offset: number) => table[offset]!
}

function findUncoveredSubIntervals(
  start: number,
  end: number,
  accepted: readonly NormalizedSegment[],
): Array<[number, number]> {
  const gaps: Array<[number, number]> = []
  let cursor = start
  for (const seg of accepted) {
    if (seg.virtualEnd <= cursor) continue
    if (seg.virtualStart >= end) break
    if (seg.virtualStart > cursor) {
      gaps.push([cursor, seg.virtualStart])
    }
    cursor = Math.max(cursor, seg.virtualEnd)
    if (cursor >= end) break
  }
  if (cursor < end) gaps.push([cursor, end])
  return gaps
}

function insertSorted(accepted: NormalizedSegment[], segment: NormalizedSegment): void {
  let lo = 0
  let hi = accepted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (accepted[mid]!.virtualStart < segment.virtualStart) lo = mid + 1
    else hi = mid
  }
  accepted.splice(lo, 0, segment)
}

/**
 * Normalizes raw `VirtualTsSpan[]` into strictly ordered, virtual-disjoint,
 * bounds-checked TypeScript 7.1 `SpanMapSegment[]` tuples.
 *
 * Narrower inner spans take precedence over enclosing outer spans; uncovered
 * gaps of an outer span are carved out and retained so diagnostics landing on
 * synthetic wrapper tokens (such as component prop keys) still map back to the
 * original SFC element.
 */
export function normalizeVirtualTsSpans(
  virtualCode: string,
  originalSource: string,
  rawSpans: readonly VirtualTsSpan[],
  positionEncoding: PositionEncoding = 'utf-16',
): SpanMapSegment[] {
  const vMax = virtualCode.length
  const oMax = originalSource.length
  if (vMax === 0 || oMax === 0 || rawSpans.length === 0) return []

  const candidates: CandidateSpan[] = []
  for (let i = 0; i < rawSpans.length; i++) {
    const span = rawSpans[i]!
    const virtualStart = Math.max(0, Math.min(span.start, vMax))
    const virtualEnd = Math.max(0, Math.min(span.end, vMax))
    const originalStart = Math.max(0, Math.min(span.origStart, oMax))
    const originalEnd = Math.max(0, Math.min(span.origEnd, oMax))
    if (virtualEnd <= virtualStart || originalEnd <= originalStart) continue
    candidates.push({ virtualStart, virtualEnd, originalStart, originalEnd, order: i })
  }

  candidates.sort((a, b) => {
    const lenDiff = a.virtualEnd - a.virtualStart - (b.virtualEnd - b.virtualStart)
    if (lenDiff !== 0) return lenDiff
    if (a.virtualStart !== b.virtualStart) return a.virtualStart - b.virtualStart
    const origLenDiff = a.originalEnd - a.originalStart - (b.originalEnd - b.originalStart)
    if (origLenDiff !== 0) return origLenDiff
    return a.order - b.order
  })

  const accepted: NormalizedSegment[] = []
  for (const cand of candidates) {
    const gaps = findUncoveredSubIntervals(cand.virtualStart, cand.virtualEnd, accepted)
    if (gaps.length === 0) continue

    const isWholeVerbatim =
      cand.virtualEnd - cand.virtualStart === cand.originalEnd - cand.originalStart &&
      virtualCode.slice(cand.virtualStart, cand.virtualEnd) ===
        originalSource.slice(cand.originalStart, cand.originalEnd)

    for (const [gapStart, gapEnd] of gaps) {
      if (isWholeVerbatim) {
        const delta = gapStart - cand.virtualStart
        const origStart = cand.originalStart + delta
        const origEnd = origStart + (gapEnd - gapStart)
        insertSorted(accepted, {
          virtualStart: gapStart,
          virtualEnd: gapEnd,
          originalStart: origStart,
          originalEnd: origEnd,
          kind: SPAN_MAP_KIND.Verbatim,
        })
      } else {
        const isGapVerbatim =
          gapEnd - gapStart === cand.originalEnd - cand.originalStart &&
          virtualCode.slice(gapStart, gapEnd) ===
            originalSource.slice(cand.originalStart, cand.originalEnd)
        insertSorted(accepted, {
          virtualStart: gapStart,
          virtualEnd: gapEnd,
          originalStart: cand.originalStart,
          originalEnd: cand.originalEnd,
          kind: isGapVerbatim ? SPAN_MAP_KIND.Verbatim : SPAN_MAP_KIND.Atom,
        })
      }
    }
  }

  if (positionEncoding === 'utf-16') {
    return accepted.map((seg) => [
      seg.virtualStart,
      seg.virtualEnd - seg.virtualStart,
      seg.originalStart,
      seg.originalEnd - seg.originalStart,
      seg.kind,
    ])
  }

  const mapVirtual = createOffsetMapper(virtualCode)
  const mapOriginal = createOffsetMapper(originalSource)
  return accepted.map((seg) => {
    const vStart = mapVirtual ? mapVirtual(seg.virtualStart) : seg.virtualStart
    const vEnd = mapVirtual ? mapVirtual(seg.virtualEnd) : seg.virtualEnd
    const oStart = mapOriginal ? mapOriginal(seg.originalStart) : seg.originalStart
    const oEnd = mapOriginal ? mapOriginal(seg.originalEnd) : seg.originalEnd
    return [vStart, vEnd - vStart, oStart, oEnd - oStart, seg.kind]
  })
}
