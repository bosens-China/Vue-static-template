import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'
import { createSiteLlmsFiles } from './src/data/llms.ts'

function injectThemeInitScript(): Plugin {
  return {
    name: 'site-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildThemeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || undefined,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    injectThemeInitScript(),
    vueStatic({
      files: () => createSiteLlmsFiles(),
    }),
  ],
})
