import { VueStaticCompileError, type PageMeta } from '@vue-static-template/core'
import { parse as parseYaml } from 'yaml'
import type {
  MarkdownFrontmatterContext,
  MarkdownFrontmatterValidator,
  ParsedFrontmatterResult,
} from './types.js'

const FRONTMATTER_RE = /^---[ \t]*\r?\n(?:---[ \t]*(?:\r?\n|$)|([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$))/

function normalizeYamlValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (Array.isArray(value)) return value.map((item) => normalizeYamlValue(item))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = normalizeYamlValue(v)
    }
    return out
  }
  return value
}

function toStringRecord(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v !== undefined && v !== null) out[k] = String(v)
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function toLinksArray(raw: unknown): ReadonlyArray<Record<string, string>> | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: Array<Record<string, string>> = []
  for (const item of raw) {
    const rec = toStringRecord(item)
    if (rec) out.push(rec)
  }
  return out.length > 0 ? out : undefined
}

export function extractPageMetaFromFrontmatter(frontmatter: Record<string, unknown>): {
  meta?: PageMeta
  layout?: boolean
} {
  const meta: PageMeta = {}
  if (typeof frontmatter.title === 'string') meta.title = frontmatter.title
  if (typeof frontmatter.description === 'string') meta.description = frontmatter.description
  if (typeof frontmatter.lang === 'string') meta.lang = frontmatter.lang
  if (typeof frontmatter.canonical === 'string') meta.canonical = frontmatter.canonical
  const extraMeta = toStringRecord(frontmatter.meta)
  if (extraMeta) meta.meta = extraMeta
  const links = toLinksArray(frontmatter.links)
  if (links) meta.links = links

  const layout = frontmatter.layout === false ? false : undefined
  return {
    ...(Object.keys(meta).length > 0 ? { meta } : {}),
    ...(layout === false ? { layout: false } : {}),
  }
}

/** @internal */
export function parseMarkdownFrontmatter(
  source: string,
  filePath: string,
  enabled = true,
): ParsedFrontmatterResult {
  const normalized = source.startsWith('\uFEFF') ? source.slice(1) : source
  if (!enabled) {
    return { body: normalized, bodyLineOffset: 0, frontmatter: {} }
  }
  const match = FRONTMATTER_RE.exec(normalized)
  if (!match) {
    return { body: normalized, bodyLineOffset: 0, frontmatter: {} }
  }

  const rawYaml = match[1] ?? ''
  const headerSlice = match[0]
  const body = normalized.slice(headerSlice.length)
  const bodyLineOffset = headerSlice.split(/\r?\n/).length - 1

  let parsed: unknown
  try {
    parsed = parseYaml(rawYaml, { schema: 'core' })
  } catch (err) {
    const yamlErr = err as {
      message?: string
      linePos?: Array<{ line: number; col: number }>
    }
    const loc = yamlErr.linePos?.[0]
    throw new VueStaticCompileError(
      {
        code: 'INVALID_FRONTMATTER',
        file: filePath,
        line: loc ? loc.line + 1 : 1,
        column: loc?.col ?? 1,
        message: `Invalid YAML frontmatter: ${yamlErr.message ?? String(err)}`,
      },
      normalized,
    )
  }

  if (parsed === null || parsed === undefined) {
    return { body, bodyLineOffset, frontmatter: {} }
  }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new VueStaticCompileError(
      {
        code: 'INVALID_FRONTMATTER',
        file: filePath,
        line: 2,
        column: 1,
        message: 'YAML frontmatter must be a key-value mapping object.',
      },
      normalized,
    )
  }

  const frontmatter = normalizeYamlValue(parsed) as Record<string, unknown>
  const { meta, layout } = extractPageMetaFromFrontmatter(frontmatter)
  return {
    body,
    bodyLineOffset,
    frontmatter,
    ...(meta ? { meta } : {}),
    ...(layout === false ? { layout: false } : {}),
  }
}

function formatIssuePath(path: unknown): string {
  if (!Array.isArray(path) || path.length === 0) return '(root)'
  return path
    .map((seg) =>
      seg && typeof seg === 'object' && 'key' in seg
        ? String((seg as { key: unknown }).key)
        : String(seg),
    )
    .join('.')
}

/** Format a thrown validator error (Zod / Valibot `issues`, `Error`, or any value) as plain lines. */
function describeValidationError(err: unknown): string {
  const issues = (err as { issues?: unknown } | null)?.issues
  if (Array.isArray(issues) && issues.length > 0) {
    return issues
      .map((issue: { path?: unknown; message?: unknown }) => {
        return `${formatIssuePath(issue.path)}: ${String(issue.message ?? 'invalid value')}`
      })
      .join('; ')
  }
  return err instanceof Error ? err.message : String(err)
}

function validationFailure(
  err: unknown,
  context: MarkdownFrontmatterContext,
  detail?: string,
): VueStaticCompileError {
  if (err instanceof VueStaticCompileError) return err
  return new VueStaticCompileError({
    code: 'INVALID_FRONTMATTER',
    file: context.filePath,
    line: 1,
    column: 1,
    message: `Frontmatter validation failed for route "${context.route}": ${detail ?? describeValidationError(err)}`,
    hint: 'Fix the frontmatter fields listed above in this `.md` file, or relax the `validateFrontmatter` schema passed to `markdown()`.',
  })
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof (value as { then?: unknown }).then === 'function'
  )
}

function applyValidatedFrontmatter(
  parsed: ParsedFrontmatterResult,
  validated: unknown,
  context: MarkdownFrontmatterContext,
): ParsedFrontmatterResult {
  if (validated === null || typeof validated !== 'object' || Array.isArray(validated)) {
    throw validationFailure(null, context, '`validateFrontmatter` must return a key-value object.')
  }
  const frontmatter = validated as Record<string, unknown>
  const { meta, layout } = extractPageMetaFromFrontmatter(frontmatter)
  return {
    body: parsed.body,
    bodyLineOffset: parsed.bodyLineOffset,
    frontmatter,
    ...(meta ? { meta } : {}),
    ...(layout === false ? { layout: false } : {}),
  }
}

/**
 * Run the user `validateFrontmatter` hook on parsed frontmatter and re-derive `meta` / `layout`
 * from the validated (possibly normalized) data. Returns synchronously for sync validators and a
 * promise for async ones; thrown errors become `INVALID_FRONTMATTER` diagnostics.
 */
export function runFrontmatterValidator(
  parsed: ParsedFrontmatterResult,
  validator: MarkdownFrontmatterValidator,
  context: MarkdownFrontmatterContext,
): ParsedFrontmatterResult | Promise<ParsedFrontmatterResult> {
  let raw: unknown
  try {
    raw = validator({ ...parsed.frontmatter }, { ...context })
  } catch (err) {
    throw validationFailure(err, context)
  }
  if (isThenable(raw)) {
    return Promise.resolve(raw).then(
      (value) => applyValidatedFrontmatter(parsed, value, context),
      (err: unknown) => {
        throw validationFailure(err, context)
      },
    )
  }
  return applyValidatedFrontmatter(parsed, raw, context)
}

/** True when `runFrontmatterValidator` returned a promise (async validator). */
export function isAsyncValidation<T>(value: T | Promise<T>): value is Promise<T> {
  return isThenable(value)
}
