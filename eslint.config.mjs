import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import vueStatic from '@vue-static-template/eslint-plugin'
import tseslint from 'typescript-eslint'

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
      },
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/require-v-for-key': 'off',
      'vue/no-v-html': 'off',
      'vue/no-textarea-mustache': 'off',
    },
  },
  {
    files: ['packages/core/**/*.ts'],
    rules: {
      'vue/prefer-import-from-vue': 'off',
    },
  },
  {
    // Dogfood the thin-bridge plugin on the docs site only: rules delegate to `@vue-static-template/core`.
    files: ['site/src/**/*.vue'],
    plugins: { 'vue-static': vueStatic },
    rules: { 'vue-static/valid-sfc': 'error' },
  },
  {
    files: ['site/src/**/*.{ts,mts,js,mjs}'],
    plugins: { 'vue-static': vueStatic },
    rules: { 'vue-static/no-external-compile-macro': 'error' },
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
