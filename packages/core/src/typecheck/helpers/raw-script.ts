import { parseScriptAst } from '../../utils/ast.js'
import type { VirtualTsBuilder } from '../types.js'

interface MultilineScanState {
  inBlockComment: boolean
  /** Stack of brace depths for active nested template literal `${...}` expressions; `-1` means inside a template text chunk. */
  templateStack: number[]
}

const IMPORT_START_RE = /^\s*import(?:\s|$|['"{*])/
const NON_DECL_IMPORT_RE = /^\s*import\s*[(.]/
const IMPORT_ATTR_CONT_RE = /^\s*(?:with|assert)\s*\{/

function isInsideTemplateChunk(state: MultilineScanState): boolean {
  return (
    state.templateStack.length > 0 && state.templateStack[state.templateStack.length - 1] === -1
  )
}

function updateMultilineState(line: string, state: MultilineScanState): void {
  let i = 0
  const len = line.length
  while (i < len) {
    if (state.inBlockComment) {
      const end = line.indexOf('*/', i)
      if (end === -1) return
      state.inBlockComment = false
      i = end + 2
      continue
    }
    if (isInsideTemplateChunk(state)) {
      const ch = line[i]!
      if (ch === '\\') {
        i += 2
        continue
      }
      if (ch === '`') {
        state.templateStack.pop()
        i++
        continue
      }
      if (ch === '$' && line[i + 1] === '{') {
        state.templateStack[state.templateStack.length - 1] = 0
        i += 2
        continue
      }
      i++
      continue
    }

    const ch = line[i]!
    const next = line[i + 1]
    if (ch === '/' && next === '/') return
    if (ch === '/' && next === '*') {
      state.inBlockComment = true
      i += 2
      continue
    }
    if (ch === "'" || ch === '"') {
      const quote = ch
      i++
      while (i < len) {
        if (line[i] === '\\') {
          i += 2
          continue
        }
        if (line[i] === quote) {
          i++
          break
        }
        i++
      }
      continue
    }
    if (ch === '`') {
      state.templateStack.push(-1)
      i++
      continue
    }
    if (state.templateStack.length > 0) {
      const topIdx = state.templateStack.length - 1
      if (ch === '{') {
        state.templateStack[topIdx] = state.templateStack[topIdx]! + 1
      } else if (ch === '}') {
        const depth = state.templateStack[topIdx]!
        state.templateStack[topIdx] = depth === 0 ? -1 : depth - 1
      }
    }
    i++
  }
}

function isCompleteImportBlock(code: string): boolean {
  const parsed = parseScriptAst(code, false)
  return (
    !parsed.error &&
    parsed.program.body.length > 0 &&
    parsed.program.body.every((stmt) => stmt.type === 'ImportDeclaration')
  )
}

function findImportEndLine(lines: readonly string[], startIdx: number): number {
  let candidate = ''
  for (let endIdx = startIdx; endIdx < lines.length; endIdx++) {
    const line = lines[endIdx]!
    candidate = endIdx === startIdx ? line : `${candidate}\n${line}`
    // An ImportDeclaration can only end on a line with a specifier quote or attribute `}`.
    if (!/['"}]/.test(line)) continue
    if (!isCompleteImportBlock(candidate)) continue
    const nextLine = lines[endIdx + 1]
    if (nextLine !== undefined && IMPORT_ATTR_CONT_RE.test(nextLine)) continue
    return endIdx
  }
  return -1
}

/**
 * Fallback emitter used only in `tolerant: true` mode when `<script setup>`
 * itself has a transient syntax error (e.g. user is typing `const x = user.`).
 * Hoists complete top-level `import` statements — including multiline
 * `import { ... } from '...'` and bare side-effect `import './styles.css'` —
 * to module scope with exact 1:1 source mappings while keeping the rest inside
 * `function __vstSetup()`.
 */
export function emitRawScriptImportsFallback(
  scriptContent: string,
  baseOffset: number,
  topBuilder: VirtualTsBuilder,
): Set<number> {
  const hoistedLines = new Set<number>()
  const lines = scriptContent.split('\n')
  const lineStarts: number[] = new Array(lines.length)
  let offset = 0
  for (let i = 0; i < lines.length; i++) {
    lineStarts[i] = offset
    offset += lines[i]!.length + 1
  }

  const state: MultilineScanState = { inBlockComment: false, templateStack: [] }
  let lineIdx = 0
  while (lineIdx < lines.length) {
    const line = lines[lineIdx]!
    const atTopLevel = !state.inBlockComment && state.templateStack.length === 0
    if (atTopLevel && IMPORT_START_RE.test(line) && !NON_DECL_IMPORT_RE.test(line)) {
      const endIdx = findImportEndLine(lines, lineIdx)
      if (endIdx !== -1) {
        for (let k = lineIdx; k <= endIdx; k++) {
          hoistedLines.add(k)
          const rawLine = lines[k]!
          if (rawLine.length > 0) {
            const start = baseOffset + lineStarts[k]!
            topBuilder.appendMapped(rawLine, start, start + rawLine.length, 'script')
          }
          topBuilder.appendLine()
        }
        lineIdx = endIdx + 1
        continue
      }
    }
    updateMultilineState(line, state)
    lineIdx++
  }
  return hoistedLines
}

export function emitRawScriptBodyFallback(
  scriptContent: string,
  baseOffset: number,
  hoistedLines: ReadonlySet<number>,
  bodyBuilder: VirtualTsBuilder,
): void {
  let offset = 0
  let lineIdx = 0
  const lines = scriptContent.split('\n')
  for (const line of lines) {
    const lineLen = line.length
    if (!hoistedLines.has(lineIdx)) {
      bodyBuilder.append('  ')
      if (lineLen > 0) {
        bodyBuilder.appendMapped(line, baseOffset + offset, baseOffset + offset + lineLen, 'script')
      }
      bodyBuilder.appendLine()
    }
    offset += lineLen + 1
    lineIdx++
  }
}
