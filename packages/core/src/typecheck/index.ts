import { getCompilerRuntime, withCompilerRuntime } from '../runtime/adapter.js'
import { parseSfc } from '../sfc/parse.js'
import { parseGenericParamNames } from '../sfc/type-resolve/generics.js'
import { emitScriptImportsAndTopTypes, emitScriptSetupBody } from './script-emit.js'
import { emitTemplateTypecheckBlock } from './template-emit.js'
import { VirtualTsBuilder, type GenerateVirtualTsOptions, type VirtualTsResult } from './types.js'

export {
  lineColToOffset,
  mapVirtualOffsetToSfc,
  type GenerateVirtualTsOptions,
  type MappedSfcPosition,
  type VirtualTsResult,
  type VirtualTsSpan,
} from './types.js'

export interface GenerateVirtualTsWithHelpersOptions extends GenerateVirtualTsOptions {
  /** Relative import specifier to shared `_helpers.ts` emitted by CLI. */
  helpersImport?: string
}

export function generateTypecheckHelpersContent(
  frameworkTypesPackage = '@vue-static-template/core/reactivity',
): string {
  return `import type { ComputedRef, Ref, ShallowRef, TemplateRef } from ${JSON.stringify(frameworkTypesPackage)}

export type __VstEventHandler = { bivariance(...args: never[]): unknown }['bivariance']

export type __VstUnwrap<T> =
  T extends Ref<infer V> ? V :
  T extends ShallowRef<infer V> ? V :
  T extends ComputedRef<infer V> ? V :
  T extends TemplateRef<infer V> ? V :
  T

export type __VstCamelCase<S extends string> =
  S extends \`\${infer H}-\${infer R}\` ? \`\${H}\${__VstCamelCase<Capitalize<R>>}\` : S

export type __VstEmitsToProps<E, Fallback extends Record<string, unknown> = {}> =
  E extends (...args: never[]) => void
    ? Fallback
    : {
        [K in keyof E & string as \`on\${Capitalize<__VstCamelCase<K>>}\`]?: E[K] extends readonly unknown[]
          ? (...args: E[K]) => void
          : __VstEventHandler
      }

export interface __VstFallthroughAttrs {
  class?: unknown
  style?: unknown
  id?: string
  role?: string
  tabindex?: string | number
  title?: string
  onClick?: __VstEventHandler
  onInput?: __VstEventHandler
  onChange?: __VstEventHandler
  onFocus?: __VstEventHandler
  onBlur?: __VstEventHandler
  onKeydown?: __VstEventHandler
  onKeyup?: __VstEventHandler
  onSubmit?: __VstEventHandler
  [attr: \`data-\${string}\`]: unknown
  [attr: \`aria-\${string}\`]: unknown
}

export type __VstComponentProps<P, E> = P & Omit<__VstFallthroughAttrs, keyof P | keyof E> & E

export function __vstUnwrap<T>(value: T): __VstUnwrap<T> {
  return value as unknown as __VstUnwrap<T>
}

export function __vstVModel<T>(_ref: Ref<T> | ShallowRef<T>): void {}

export function __vstOnEvent(_handler: __VstEventHandler): void {}

export function __vstForValues<T>(src: readonly T[] | Set<T> | Iterable<T> | null | undefined): T[]
export function __vstForValues<T extends object>(src: T | null | undefined): Array<T[keyof T]>
export function __vstForValues(src: number): number[]
export function __vstForValues(): unknown[] {
  return []
}

export function __vstForEntries<T>(
  src: readonly T[] | Set<T> | Iterable<T> | null | undefined,
): Array<[T, number]>
export function __vstForEntries<T extends object>(
  src: T | null | undefined,
): Array<[T[keyof T], keyof T & string, number]>
export function __vstForEntries(src: number): Array<[number, number]>
export function __vstForEntries(): unknown[] {
  return []
}

export function __vstRenderComp<C extends (...args: never[]) => unknown>(comp: C): C
export function __vstRenderComp<C extends new (...args: never[]) => { $props: unknown }>(
  comp: C,
): (props: InstanceType<C>['$props']) => void
export function __vstRenderComp(_comp: unknown): (props: Record<string, unknown>) => void
export function __vstRenderComp(comp: unknown): unknown {
  return comp
}
`
}

export function generateVirtualTsForSfc(
  source: string,
  filePath: string,
  options: GenerateVirtualTsWithHelpersOptions = {},
): VirtualTsResult {
  const runtime = options.runtime ?? getCompilerRuntime()
  return withCompilerRuntime(runtime, () => {
    const sfc = parseSfc(source, filePath)
    const builder = new VirtualTsBuilder()

    const hp = options.helpersImport ? '__vst.' : ''
    if (options.helpersImport) {
      builder.appendLine(`import * as __vst from ${JSON.stringify(options.helpersImport)}`)
      builder.appendLine('void __vst')
    } else {
      builder.append(generateTypecheckHelpersContent(options.frameworkTypesPackage))
    }

    const { hoistedIndices, componentBindings } = emitScriptImportsAndTopTypes(
      sfc,
      builder,
      options,
    )

    const genericClause = sfc.scriptGeneric ? `<${sfc.scriptGeneric}>` : ''
    builder.appendLine(`function __vstSetup${genericClause}() {`)

    const meta = emitScriptSetupBody(sfc, builder, hoistedIndices, componentBindings, options, hp)
    if (!options.declarationOnly) {
      emitTemplateTypecheckBlock(sfc, builder, meta, hp)
    }

    builder.appendLine(
      `  type __VstComponentSig = (props: ${hp}__VstComponentProps<${meta.propsTypeExpr}, ${meta.emitsTypeExpr}>) => unknown`,
    )
    builder.appendLine('  return null as unknown as __VstComponentSig')
    builder.appendLine('}')

    if (sfc.scriptGeneric) {
      const genericArgs = `<${[...parseGenericParamNames(sfc.scriptGeneric)].join(', ')}>`
      builder.appendLine(
        `export default function __vstComponent${genericClause}(__props: Parameters<ReturnType<typeof __vstSetup${genericArgs}>>[0]): unknown {`,
      )
      builder.appendLine('  return __props')
      builder.appendLine('}')
    } else {
      builder.appendLine('declare const __vstDefault: ReturnType<typeof __vstSetup>')
      builder.appendLine('export default __vstDefault')
    }

    return {
      code: builder.toString(),
      spans: builder.spans,
      hasScript: sfc.scriptContent !== null,
      hasTemplate: sfc.templateAst !== null,
    }
  })
}
