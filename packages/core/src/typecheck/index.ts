import { getCompilerRuntime, withCompilerRuntime } from '../runtime/adapter.js'
import { parseGenericParamNames } from '../sfc/type-resolve/generics.js'
import { generateAmbientMacroDecls, generateTypecheckHelpersContent } from './helpers/index.js'
import { normalizeVirtualTsSpans } from './helpers/spans.js'
import { parseSfcForTypecheck } from './helpers/tolerant-parse.js'
import { emitScriptImportsAndTopTypes, emitScriptSetupBody } from './script-emit.js'
import { emitTemplateTypecheckBlock } from './template-emit.js'
import { VirtualTsBuilder, type GenerateVirtualTsOptions, type VirtualTsResult } from './types.js'

export { generateTypecheckHelpersContent, normalizeVirtualTsSpans }
export {
  lineColToOffset,
  mapVirtualOffsetToSfc,
  type GenerateVirtualTsOptions,
  type MappedSfcPosition,
  type VirtualTsResult,
  type VirtualTsSpan,
} from './types.js'

/** @internal */
export interface GenerateVirtualTsWithHelpersOptions extends GenerateVirtualTsOptions {
  /** Relative import specifier to shared `_helpers.ts` emitted by CLI. */
  helpersImport?: string
}

/** @internal */
export function generateVirtualTsForSfc(
  source: string,
  filePath: string,
  options: GenerateVirtualTsWithHelpersOptions = {},
): VirtualTsResult {
  const runtime = options.runtime ?? getCompilerRuntime()
  const tolerant = Boolean(options.tolerant)
  return withCompilerRuntime(runtime, () => {
    const sfc = parseSfcForTypecheck(source, filePath, tolerant)
    const builder = new VirtualTsBuilder()

    const hp = options.helpersImport ? '__vst.' : ''
    if (options.helpersImport) {
      builder.appendLine(`import * as __vst from ${JSON.stringify(options.helpersImport)}`)
      builder.appendLine('void __vst')
    } else {
      builder.append(generateTypecheckHelpersContent(options.frameworkTypesPackage))
    }

    const { hoistedIndices, componentBindings, importedNames } = emitScriptImportsAndTopTypes(
      sfc,
      builder,
      options,
    )
    if (!options.helpersImport) {
      builder.append(generateAmbientMacroDecls(importedNames))
    }

    const genericClause = sfc.scriptGeneric ? `<${sfc.scriptGeneric}>` : ''
    builder.appendLine(`function __vstSetup${genericClause}() {`)

    const meta = emitScriptSetupBody(sfc, builder, hoistedIndices, componentBindings, options, hp)
    const slotsTypeExpr = options.declarationOnly
      ? meta.slotsRawType
        ? `(${meta.slotsRawType})`
        : '{}'
      : emitTemplateTypecheckBlock(sfc, builder, meta, hp, tolerant).slotsTypeExpr

    builder.appendLine(
      `  type __VstComponentSig = (props: ${hp}__VstComponentProps<${meta.propsTypeExpr}, ${meta.emitsTypeExpr}>) => ${hp}__VstRendered<${slotsTypeExpr}>`,
    )
    builder.appendLine('  return null as unknown as __VstComponentSig')
    builder.appendLine('}')

    if (sfc.scriptGeneric) {
      const genericArgs = `<${[...parseGenericParamNames(sfc.scriptGeneric)].join(', ')}>`
      const sigType = `ReturnType<typeof __vstSetup${genericArgs}>`
      builder.appendLine(
        `export default function __vstComponent${genericClause}(__props: Parameters<${sigType}>[0]): ReturnType<${sigType}> {`,
      )
      builder.appendLine(`  return __props as unknown as ReturnType<${sigType}>`)
      builder.appendLine('}')
    } else {
      builder.appendLine('declare const __vstDefault: ReturnType<typeof __vstSetup>')
      builder.appendLine('export default __vstDefault')
    }

    return {
      code: builder.toString(),
      spans: normalizeVirtualTsSpans(builder.spans),
      hasScript: sfc.scriptContent !== null,
      hasTemplate: sfc.templateAst !== null,
    }
  })
}
