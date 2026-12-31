import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { createHooksFiles } from './src/data/llms.ts'

const ANTI_FOUC_SCRIPT = `(() => {
  try {
    const saved = localStorage.getItem('lu-theme');
    const isDark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  } catch {}
})();`

const SIDEBAR_SCROLL_SCRIPT = `(() => {
  try {
    const key = 'vst-sidebar-scroll-hooks';
    const run = () => {
      const el = document.querySelector('[data-sidebar-scroll="hooks"]');
      if (!el) return false;
      const saved = sessionStorage.getItem(key);
      if (saved !== null) {
        el.scrollTop = Number(saved) || 0;
      } else {
        const active = el.querySelector('.is-active');
        if (active) active.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      const save = () => {
        try { sessionStorage.setItem(key, String(el.scrollTop)); } catch {}
      };
      el.addEventListener('scroll', save, { passive: true });
      el.addEventListener('click', save, { capture: true });
      window.addEventListener('pagehide', save);
      return true;
    };
    if (!run()) document.addEventListener('DOMContentLoaded', run, { once: true });
  } catch {}
})();`

function injectThemeInitScript(): Plugin {
  return {
    name: 'hooks-theme-init',
    transformIndexHtml() {
      return [
        { tag: 'script', children: ANTI_FOUC_SCRIPT, injectTo: 'head-prepend' },
        { tag: 'script', children: SIDEBAR_SCROLL_SCRIPT, injectTo: 'body' },
      ]
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  build: {
    assetsDir: 'hooks/assets',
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
      files: () => createHooksFiles(),
    }),
  ],
})
