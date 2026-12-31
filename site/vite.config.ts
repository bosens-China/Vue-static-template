import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildColorModeInitScript } from '@vue-static-template/lulu/utils/color-mode'
import { createSiteLlmsFiles } from './src/data/llms.ts'

function injectColorModeInitScript(): Plugin {
  return {
    name: 'site-color-mode-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildColorModeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || undefined,
  build: {
    minify: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    injectColorModeInitScript(),
    vueStatic({
      site: 'https://bosens-china.github.io/Vue-static-template',
      i18n: {
        defaultLocale: 'zh',
        locales: ['zh', 'en'],
        htmlLangs: { zh: 'zh-CN', en: 'en-US' },
      },
      minifyHtml: true,
      files: () => createSiteLlmsFiles(),
    }),
  ],
})
