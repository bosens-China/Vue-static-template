import path from 'node:path'
import { pathToFileURL } from 'node:url'

const JS_IDENTIFIER_RE = /^[A-Za-z_$][\w$]*$/
const RESERVED_WORDS = new Set(
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await'.split(
    ' ',
  ),
)

export interface TextEdit {
  start: number
  end: number
  replacement: string
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function toJsDataUrl(code: string): string {
  return `data:text/javascript;base64,${Buffer.from(code, 'utf-8').toString('base64')}`
}

export function applyTextEdits(source: string, edits: TextEdit[]): string {
  if (edits.length === 0) return source
  let output = source
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    output = `${output.slice(0, edit.start)}${edit.replacement}${output.slice(edit.end)}`
  }
  return output
}

export function collectImportMetaEdits(node: unknown, filePath: string, edits: TextEdit[]): void {
  if (!isRecord(node)) return
  const obj = isRecord(node.object) ? node.object : null
  const prop = isRecord(node.property) ? node.property : null
  if (
    node.type === 'MemberExpression' &&
    node.computed === false &&
    obj?.type === 'MetaProperty' &&
    isRecord(obj.meta) &&
    obj.meta.name === 'import' &&
    isRecord(obj.property) &&
    obj.property.name === 'meta' &&
    prop?.type === 'Identifier' &&
    typeof prop.name === 'string' &&
    typeof node.start === 'number' &&
    typeof node.end === 'number'
  ) {
    const target =
      prop.name === 'url'
        ? pathToFileURL(filePath).href
        : prop.name === 'dirname'
          ? path.dirname(filePath)
          : prop.name === 'filename'
            ? filePath
            : undefined
    if (target !== undefined) {
      edits.push({ start: node.start, end: node.end, replacement: JSON.stringify(target) })
      return
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end') continue
    if (Array.isArray(value)) {
      for (const item of value) collectImportMetaEdits(item, filePath, edits)
    } else if (isRecord(value)) {
      collectImportMetaEdits(value, filePath, edits)
    }
  }
}

export function compileJsonToDataUrl(jsonPath: string, readFile: (fp: string) => string): string {
  const parsed: unknown = JSON.parse(readFile(jsonPath))
  const lines = [`const __data = ${JSON.stringify(parsed)};`, 'export default __data;']
  if (isRecord(parsed)) {
    for (const key of Object.keys(parsed)) {
      if (JS_IDENTIFIER_RE.test(key) && !RESERVED_WORDS.has(key)) {
        lines.push(`export const ${key} = __data[${JSON.stringify(key)}];`)
      }
    }
  }
  return toJsDataUrl(lines.join('\n'))
}
