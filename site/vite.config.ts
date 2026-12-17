import path from 'node:path'
import { defineConfig } from 'vite'
import UnoCSS from 'unocss/vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { createSiteLlmsFiles } from './src/data/llms'

export default defineConfig({
  base: process.env.SITE_BASE || undefined,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    UnoCSS(),
    vueStatic({
      staticFiles: () => createSiteLlmsFiles(),
    }),
  ],
})
