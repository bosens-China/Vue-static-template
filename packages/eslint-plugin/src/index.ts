import type { ESLint, Linter, Rule } from 'eslint'
import { noExternalCompileMacroRule } from './rules/no-external-compile-macro.js'
import { validSfcRule } from './rules/valid-sfc.js'
import { VERSION } from './version.js'
import { vueParser, type VuePassthroughParser } from './vue-parser.js'

export { noExternalCompileMacroRule } from './rules/no-external-compile-macro.js'
export { validSfcRule } from './rules/valid-sfc.js'
export {
  vueParser,
  type ParseForESLintResult,
  type VuePassthroughAst,
  type VuePassthroughParser,
} from './vue-parser.js'

export const rules: {
  'valid-sfc': Rule.RuleModule
  'no-external-compile-macro': Rule.RuleModule
} = {
  'valid-sfc': validSfcRule,
  'no-external-compile-macro': noExternalCompileMacroRule,
}

export interface VueStaticEslintPlugin extends ESLint.Plugin {
  meta: {
    name: string
    version: string
  }
  rules: typeof rules
  vueParser: VuePassthroughParser
  configs: {
    recommended: Linter.Config[]
  }
}

const recommendedConfigs: Linter.Config[] = []

export const vueStaticEslint: VueStaticEslintPlugin = {
  meta: {
    name: '@vue-static-template/eslint-plugin',
    version: VERSION,
  },
  rules,
  vueParser,
  configs: {
    recommended: recommendedConfigs,
  },
}

recommendedConfigs.push(
  {
    name: 'vue-static/vue',
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
    },
    plugins: {
      'vue-static': vueStaticEslint,
    },
    rules: {
      'vue-static/valid-sfc': 'error',
    },
  },
  {
    name: 'vue-static/scripts',
    files: ['**/*.{ts,mts,js,mjs}'],
    plugins: {
      'vue-static': vueStaticEslint,
    },
    rules: {
      'vue-static/no-external-compile-macro': 'error',
    },
  },
)

export const configs = vueStaticEslint.configs

export default vueStaticEslint
