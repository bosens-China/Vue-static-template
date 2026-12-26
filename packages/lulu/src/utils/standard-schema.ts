/**
 * Zero-dependency inlined copy of the Standard Schema v1 contract (https://standardschema.dev).
 * Any Zod v4 / Zod mini / Valibot / ArkType schema satisfies `LuStandardSchema`, so
 * `<LuForm :schema="schema">` accepts them without LuLu bundling or depending on any of them.
 */

export interface LuStandardPathSegment {
  readonly key: PropertyKey
}

export interface LuStandardIssue {
  readonly message: string
  readonly path?: ReadonlyArray<PropertyKey | LuStandardPathSegment> | undefined
}

export type LuStandardResult<Output = unknown> =
  | { readonly value: Output; readonly issues?: undefined }
  | { readonly issues: ReadonlyArray<LuStandardIssue> }

export interface LuStandardSchema<Output = unknown> {
  readonly '~standard': {
    readonly version: 1
    readonly vendor: string
    readonly validate: (
      value: unknown,
    ) => LuStandardResult<Output> | Promise<LuStandardResult<Output>>
  }
}

export interface StandardSchemaValidationResult {
  valid: boolean
  /** First issue message per top-level field name (`path[0]`). */
  errors: Record<string, string>
  /** First issue message without a path (whole-form level), or `''`. */
  rootMessage: string
}

function pathToFieldName(path: LuStandardIssue['path']): string {
  const head = path?.[0]
  if (head === undefined) {
    return ''
  }
  const key = typeof head === 'object' ? head.key : head
  return String(key)
}

/**
 * Validate the whole form value object with any Standard Schema compatible validator.
 * Never rejects: thrown errors become a root-level message so the form can surface them.
 */
export async function validateWithStandardSchema(
  schema: LuStandardSchema,
  values: Record<string, unknown>,
): Promise<StandardSchemaValidationResult> {
  const result: StandardSchemaValidationResult = { valid: true, errors: {}, rootMessage: '' }
  try {
    const out = await schema['~standard'].validate(values)
    if (!out.issues || out.issues.length === 0) {
      return result
    }
    result.valid = false
    for (const issue of out.issues) {
      const name = pathToFieldName(issue.path)
      if (name === '') {
        result.rootMessage ||= issue.message
      } else if (!(name in result.errors)) {
        result.errors[name] = issue.message
      }
    }
  } catch (error) {
    result.valid = false
    result.rootMessage = error instanceof Error && error.message ? error.message : '表单校验失败'
  }
  return result
}
