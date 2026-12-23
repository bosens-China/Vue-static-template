import { isAsyncValidation, runFrontmatterValidator } from '../frontmatter.js'
import type {
  MarkdownFrontmatterContext,
  MarkdownFrontmatterValidator,
  ParsedFrontmatterResult,
} from '../types.js'
import {
  cloneParsedFrontmatter,
  fingerprintText,
  getCacheStore,
  getFunctionId,
  lruGet,
  lruSet,
  normalizeCachePath,
  type ValidationCacheEntry,
} from './store.js'

/**
 * Run `validateFrontmatter` at most once per `(validator, file, route, source)`: `inspectPage`,
 * `getPages()` and `transformPage` share the validated result (validators are assumed deterministic).
 * Sync validators return synchronously; async ones share one in-flight promise. Failures are never cached.
 */
export function getValidatedFrontmatter(
  parsed: ParsedFrontmatterResult,
  source: string,
  validator: MarkdownFrontmatterValidator,
  context: MarkdownFrontmatterContext,
): ParsedFrontmatterResult | Promise<ParsedFrontmatterResult> {
  const store = getCacheStore()
  const key = [
    normalizeCachePath(context.filePath),
    context.route,
    context.slug,
    getFunctionId(validator),
    fingerprintText(source),
  ].join('\0')

  const cached = lruGet(store.validation, key)
  if (cached && cached.source === source) {
    store.counters.validationHits++
    if (cached.result) return cloneParsedFrontmatter(cached.result)
    if (cached.pending) return cached.pending.then(cloneParsedFrontmatter)
  }

  store.counters.validationMisses++
  const validated = runFrontmatterValidator(parsed, validator, context)
  if (!isAsyncValidation(validated)) {
    lruSet(store.validation, key, { source, result: cloneParsedFrontmatter(validated) })
    return validated
  }

  const entry: ValidationCacheEntry = { source }
  const pending = validated.then(
    (value) => {
      entry.result = cloneParsedFrontmatter(value)
      delete entry.pending
      return entry.result
    },
    (err: unknown) => {
      if (store.validation.get(key) === entry) store.validation.delete(key)
      throw err
    },
  )
  entry.pending = pending
  pending.catch(() => undefined)
  lruSet(store.validation, key, entry)
  return validated
}
