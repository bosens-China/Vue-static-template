import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildColorModeInitScript } from '@vue-static-template/lulu/utils/color-mode'
import { createLuluFiles } from './src/data/llms.js'

function buildUnifiedThemeInitScript(): string {
  const sharedBridge = [
    ';(function () {',
    '  try {',
    "    var shared = localStorage.getItem('lu-theme')",
    "    if (shared === 'dark' || shared === 'light') {",
    "      localStorage.setItem('lulu-theme-mode', shared)",
    '    }',
    '  } catch (e) {}',
    '})()',
  ].join('\n')

  const accentRestore = [
    ';(function () {',
    '  try {',
    '    var r = document.documentElement',
    "    var isDark = r.classList.contains('dark')",
    "    var p = localStorage.getItem('lulu-theme-preset')",
    "    if (p === 'emerald') {",
    "      r.style.setProperty('--ui-blue', isDark ? '#34d399' : '#109966')",
    "      r.style.setProperty('--ui-dark-blue', isDark ? '#10b981' : '#0a754d')",
    "    } else if (p === 'indigo') {",
    "      r.style.setProperty('--ui-blue', isDark ? '#818cf8' : '#4f46e5')",
    "      r.style.setProperty('--ui-dark-blue', isDark ? '#6366f1' : '#3730a3')",
    '    }',
    '  } catch (e) {}',
    '})()',
  ].join('\n')

  return `${sharedBridge}\n${buildColorModeInitScript()}\n${accentRestore}`
}

function buildSidebarScrollScript(): string {
  return [
    ';(function () {',
    "  var key = 'vst-sidebar-scroll-lulu'",
    '  function run() {',
    '    try {',
    '      var el = document.querySelector(\'[data-sidebar-scroll="lulu"]\')',
    '      if (!el) return false',
    '      var saved = sessionStorage.getItem(key)',
    "      var hasSaved = saved !== null && saved !== ''",
    '      if (hasSaved) {',
    '        var pos = Number(saved)',
    '        if (!Number.isNaN(pos)) el.scrollTop = pos',
    '      }',
    '      var save = function () {',
    '        try {',
    '          sessionStorage.setItem(key, String(el.scrollTop))',
    '        } catch (e) {}',
    '      }',
    '      var active = el.querySelector(\'[aria-current="page"], .is-active\')',
    '      if (active) {',
    '        var ar = active.getBoundingClientRect()',
    '        var er = el.getBoundingClientRect()',
    '        if (er.height > 0 && (!hasSaved || ar.top < er.top + 4 || ar.bottom > er.bottom - 4)) {',
    '          el.scrollTop += ar.top - er.top - (er.height - ar.height) / 2',
    '          save()',
    '        }',
    '      }',
    "      el.addEventListener('scroll', save, { passive: true })",
    "      el.addEventListener('click', save)",
    "      window.addEventListener('pagehide', save)",
    '      return true',
    '    } catch (e) {',
    '      return true',
    '    }',
    '  }',
    "  if (!run()) document.addEventListener('DOMContentLoaded', run, { once: true })",
    '})()',
  ].join('\n')
}

function injectColorModeInitScript(): Plugin {
  return {
    name: 'lulu-color-mode-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildUnifiedThemeInitScript(), injectTo: 'head' }]
    },
  }
}

function injectSidebarScrollScript(): Plugin {
  return {
    name: 'lulu-sidebar-scroll',
    transformIndexHtml: {
      order: 'post',
      handler() {
        return [{ tag: 'script', children: buildSidebarScrollScript(), injectTo: 'body' }]
      },
    },
  }
}

export default defineConfig({
  base: process.env.SITE_BASE || '/',
  build: {
    assetsDir: 'lulu/assets',
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    injectColorModeInitScript(),
    injectSidebarScrollScript(),
    vueStatic({
      site: 'https://bosens-china.github.io/Vue-static-template',
      i18n: {
        defaultLocale: 'zh',
        locales: ['zh', 'en'],
        htmlLangs: { zh: 'zh-CN', en: 'en-US' },
      },
      files: () => createLuluFiles(),
    }),
  ],
})
