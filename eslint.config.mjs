import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

const vueCompilerGlobals = {
  definePageMeta: 'readonly',
  defineProps: 'readonly',
  defineEmits: 'readonly',
  defineSlots: 'readonly',
  ref: 'readonly',
  computed: 'readonly',
  useTemplateRef: 'readonly',
  useId: 'readonly',
}

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '.agents/**', 'coverage/**', '**/*.d.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...vueCompilerGlobals,
      },
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/require-v-for-key': 'off',
      'vue/no-v-html': 'off',
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
)
