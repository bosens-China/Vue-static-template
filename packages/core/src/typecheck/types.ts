import type { CompilerRuntime } from '../runtime/adapter.js'
import type { StaticDataResolver } from '../types.js'
import { offsetToLineCol } from '../utils/ast.js'

/** @internal */
export interface VirtualTsSpan {
  /** Inclusive start offset in generated virtual `.ts` code. */
  start: number
  /** Exclusive end offset in generated virtual `.ts` code. */
  end: number
  /** Inclusive start offset in the original `.vue` source. */
  origStart: number
  /** Exclusive end offset in the original `.vue` source. */
  origEnd: number
  kind: 'script' | 'template'
  /**
   * Whether virtual characters map 1:1 to original characters (`appendMapped`
   * with matching lengths). Synthetic wrappers (`addSpan`) set `false` so an
   * incidental length match never slices offsets 1:1 into unrelated tokens.
   */
  exact?: boolean
}

/** @internal */
export interface VirtualTsResult {
  code: string
  spans: VirtualTsSpan[]
  hasScript: boolean
  hasTemplate: boolean
}

/** @internal */
export interface GenerateVirtualTsOptions {
  /** Rewrites local `.vue` import specifiers (e.g. `'./Foo.vue'` -> `'./Foo.vue.ts'`). */
  resolveVueImport?: (specifier: string) => string | null
  /** Rebases relative non-`.vue` imports from original `.vue` location to shadow `.ts` location. */
  rebaseImport?: (specifier: string) => string | null
  /** Package exposing `Ref`, `ShallowRef`, `ComputedRef`, `TemplateRef` types. */
  frameworkTypesPackage?: string
  /** Optional resolver for cross-file `defineProps<ImportedInterface>()` key lookup. */
  resolver?: StaticDataResolver | null
  /** Emit only Props/Emits component signature (used for `node_modules/*.vue`). */
  declarationOnly?: boolean
  /**
   * Editor tolerance mode for language servers / Content Mappers: recovers
   * `<script setup>` and incomplete template expressions (e.g. `{{ user. }}`)
   * without throwing parse errors. Defaults to `false`.
   */
  tolerant?: boolean
  runtime?: CompilerRuntime
}

/** @internal */
export interface MappedSfcPosition {
  line: number
  column: number
  offset: number
  kind: 'script' | 'template'
}

export class VirtualTsBuilder {
  private readonly chunks: string[] = []
  private length = 0
  readonly spans: VirtualTsSpan[] = []

  append(text: string): void {
    if (!text) return
    this.chunks.push(text)
    this.length += text.length
  }

  appendLine(text = ''): void {
    this.append(`${text}\n`)
  }

  appendMapped(
    text: string,
    origStart: number,
    origEnd: number,
    kind: 'script' | 'template',
    exact?: boolean,
  ): void {
    if (!text) return
    const start = this.length
    this.chunks.push(text)
    this.length += text.length
    this.spans.push({
      start,
      end: this.length,
      origStart,
      origEnd,
      kind,
      exact: exact ?? text.length === origEnd - origStart,
    })
  }

  get currentOffset(): number {
    return this.length
  }

  addSpan(
    start: number,
    end: number,
    origStart: number,
    origEnd: number,
    kind: 'script' | 'template',
    exact = false,
  ): void {
    if (end <= start) return
    this.spans.push({ start, end, origStart, origEnd, kind, exact })
  }

  toString(): string {
    return this.chunks.join('')
  }
}

/** @internal */
export function lineColToOffset(text: string, line: number, column: number): number {
  if (line <= 1) return Math.max(0, Math.min(column - 1, text.length))
  let currentLine = 1
  let idx = 0
  while (idx < text.length && currentLine < line) {
    if (text.charCodeAt(idx) === 10) currentLine++
    idx++
  }
  return Math.max(0, Math.min(idx + Math.max(0, column - 1), text.length))
}

/** @internal */
export function mapVirtualOffsetToSfc(
  sfcSource: string,
  virtualCode: string,
  spans: readonly VirtualTsSpan[],
  virtualLine: number,
  virtualColumn: number,
): MappedSfcPosition | null {
  if (spans.length === 0) return null
  const virtOffset = lineColToOffset(virtualCode, virtualLine, virtualColumn)

  let bestInterior: VirtualTsSpan | null = null
  let bestEndpoint: VirtualTsSpan | null = null
  for (const span of spans) {
    if (virtOffset >= span.start && virtOffset < span.end) {
      if (!bestInterior || span.end - span.start <= bestInterior.end - bestInterior.start) {
        bestInterior = span
      }
    } else if (virtOffset === span.end && span.end > span.start) {
      if (!bestEndpoint || span.end - span.start <= bestEndpoint.end - bestEndpoint.start) {
        bestEndpoint = span
      }
    }
  }
  const best = bestInterior ?? bestEndpoint
  if (!best) return null

  const clampedOrig =
    best.exact === false
      ? best.origStart
      : Math.min(best.origStart + Math.max(0, virtOffset - best.start), best.origEnd)
  const pos = offsetToLineCol(sfcSource, clampedOrig)
  return {
    line: pos.line,
    column: pos.column,
    offset: clampedOrig,
    kind: best.kind,
  }
}
