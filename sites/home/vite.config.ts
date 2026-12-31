import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { createHomeLlmsFiles } from './src/data/llms.ts'

const THEME_INIT_SCRIPT = [
  '(function(){try{',
  "var s=localStorage.getItem('lu-theme');",
  "var d=s==='dark'||(s!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches);",
  'var r=document.documentElement;',
  "r.classList.toggle('dark',d);",
  "r.dataset.theme=d?'dark':'light';",
  '}catch(e){}})();',
].join('')

function injectThemeInitScript(): Plugin {
  return {
    name: 'home-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: THEME_INIT_SCRIPT, injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  build: {
    assetsDir: 'assets',
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    injectThemeInitScript(),
    vueStatic({
      site: 'https://bosens-china.github.io/Vue-static-template',
      i18n: {
        defaultLocale: 'zh',
        locales: ['zh', 'en'],
        htmlLangs: { zh: 'zh-CN', en: 'en-US' },
      },
      diagnostics: {
        rules: {
          BROKEN_STATIC_LINK: 'off',
        },
      },
      files: () => createHomeLlmsFiles(),
    }),
  ],
})
