import { normalizeVirtualTsSpans, type VirtualTsSpan } from '@vue-static-template/core'
import {
  SPAN_MAP_KIND,
  type PositionEncoding,
  type SpanMapKind,
  type SpanMapSegment,
} from './protocol.js'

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

/**
 * Encodes `VirtualTsSpan[]` into TypeScript 7.1 `SpanMapSegment[]` tuples.
 * Delegates overlap resolution and monotonic ordering to `@vue-static-template/core`'s
 * `normalizeVirtualTsSpans`, then classifies `Verbatim` vs `Atom` kinds and converts
 * UTF-16 offsets to UTF-8 byte offsets when negotiated by the client.
 */
export function encodeContentMapperSpans(
  virtualCode: string,
  originalSource: string,
  rawSpans: readonly VirtualTsSpan[],
  positionEncoding: PositionEncoding = 'utf-16',
): SpanMapSegment[] {
  const vMax = virtualCode.length
  const oMax = originalSource.length
  if (vMax === 0 || oMax === 0 || rawSpans.length === 0) return []

  const clamped: VirtualTsSpan[] = []
  for (const span of rawSpans) {
    const start = Math.max(0, Math.min(span.start, vMax))
    const end = Math.max(0, Math.min(span.end, vMax))
    const origStart = Math.max(0, Math.min(span.origStart, oMax))
    const origEnd = Math.max(0, Math.min(span.origEnd, oMax))
    if (end <= start || origEnd <= origStart) continue
    clamped.push({
      start,
      end,
      origStart,
      origEnd,
      kind: span.kind,
      ...(span.exact !== undefined ? { exact: span.exact } : {}),
    })
  }

  const normalized = normalizeVirtualTsSpans(clamped)
  const mapVirtual = positionEncoding === 'utf-8' ? createOffsetMapper(virtualCode) : null
  const mapOriginal = positionEncoding === 'utf-8' ? createOffsetMapper(originalSource) : null

  return normalized.map((seg) => {
    const vLen = seg.end - seg.start
    const oLen = seg.origEnd - seg.origStart
    const kind: SpanMapKind =
      seg.exact !== false &&
      vLen === oLen &&
      virtualCode.slice(seg.start, seg.end) === originalSource.slice(seg.origStart, seg.origEnd)
        ? SPAN_MAP_KIND.Verbatim
        : SPAN_MAP_KIND.Atom

    if (positionEncoding === 'utf-16') {
      return [seg.start, vLen, seg.origStart, oLen, kind]
    }

    const vStart = mapVirtual ? mapVirtual(seg.start) : seg.start
    const vEnd = mapVirtual ? mapVirtual(seg.end) : seg.end
    const oStart = mapOriginal ? mapOriginal(seg.origStart) : seg.origStart
    const oEnd = mapOriginal ? mapOriginal(seg.origEnd) : seg.origEnd
    return [vStart, vEnd - vStart, oStart, oEnd - oStart, kind]
  })
}
