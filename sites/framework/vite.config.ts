import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { createFrameworkFiles } from './src/data/llms.ts'

const THEME_INIT_SCRIPT = `(function(){try{var k=localStorage.getItem('lu-theme');var d=k==='dark'||(k!=='light'&&window.matchMedia('(prefers-color-scheme:dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.theme=d?'dark':'light';}catch(e){}})();`

const SIDEBAR_SCROLL_SCRIPT = `(function(){var run=function(){try{var K='vst-sidebar-scroll-framework';var el=document.querySelector('[data-sidebar-scroll="framework"]');if(!el)return false;var s=sessionStorage.getItem(K);var hasSaved=s!==null&&s!=='';if(hasSaved){el.scrollTop=Number(s)||0;}var save=function(){try{sessionStorage.setItem(K,String(el.scrollTop));}catch(e){}};var a=el.querySelector('[aria-current="page"], .is-active');if(a){var ar=a.getBoundingClientRect(),er=el.getBoundingClientRect();if(er.height>0&&(!hasSaved||ar.top<er.top+4||ar.bottom>er.bottom-4)){el.scrollTop+=ar.top-er.top-(er.height-ar.height)/2;save();}}el.addEventListener('scroll',save,{passive:true});el.addEventListener('click',save);return true;}catch(e){return true;}};if(!run()){document.addEventListener('DOMContentLoaded',run,{once:true});}})();`

function injectFrameworkInitScripts(): Plugin {
  return {
    name: 'framework-init-scripts',
    transformIndexHtml() {
      return [
        { tag: 'script', children: THEME_INIT_SCRIPT, injectTo: 'head' },
        { tag: 'script', children: SIDEBAR_SCROLL_SCRIPT, injectTo: 'body' },
      ]
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  build: {
    assetsDir: 'framework/assets',
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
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
      files: () => createFrameworkFiles(),
    }),
    injectFrameworkInitScripts(),
  ],
})
