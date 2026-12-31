import { describe, expect, it } from 'vitest'
import {
  buildBrowserHrefHelperCode,
  compilePage,
  nodeRuntime,
  resolveLocaleHref,
  resolvePageHref,
  type PageI18nConfig,
} from '../../../src/index.js'
import {
  buildBrowserHrefBindingLine,
  buildBrowserHrefHelperWithPrefixParam,
} from '../../../src/compiler/routing/href.js'
import { createMemoryResolver } from '../../helpers.js'

const i18nDefault: PageI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: false,
  unlocalizedRoutes: ['/playground'],
}

const i18nAllPrefixed: PageI18nConfig = {
  defaultLocale: 'zh',
  locales: ['zh', 'en'],
  prefixDefaultLocale: true,
  unlocalizedRoutes: ['/playground', '/404'],
}

describe('i18n href() and href.locale() resolution', () => {
  it('resolves locale prefixes, unlocalizedRoutes, /404, indexRoutes, and segment boundaries identically in Node and browser helpers', () => {
    const indexRoutes = new Set(['/playground', '/docs'])

    const makeRootBrowserHref = (opts: Parameters<typeof buildBrowserHrefHelperCode>[1]) =>
      new Function(`${buildBrowserHrefHelperCode('href', opts)}; return href;`)() as ((
        t: string,
        p?: Record<string, string | number>,
      ) => string) & {
        locale: (loc: string, t: string, p?: Record<string, string | number>) => string
      }

    const makeChildBrowserHref = (
      opts: Parameters<typeof buildBrowserHrefHelperWithPrefixParam>[1],
      rp: string,
      loc: string,
    ) => {
      const code = `${buildBrowserHrefHelperWithPrefixParam('__href', opts)}
return (rp, __vstLocale) => { ${buildBrowserHrefBindingLine('__href', 'rp', '__vstLocale')}; return href }`
      const factory = new Function(code)() as (
        r: string,
        l: string,
      ) => ((t: string, p?: Record<string, string | number>) => string) & {
        locale: (loc: string, t: string, p?: Record<string, string | number>) => string
      }
      return factory(rp, loc)
    }

    const enOpts = {
      rootPrefix: '../',
      cleanUrls: false,
      indexRoutes,
      i18n: i18nDefault,
      locale: 'en',
    }
    const enClean = { ...enOpts, cleanUrls: true }
    const zhOpts = {
      rootPrefix: './',
      cleanUrls: false,
      indexRoutes,
      i18n: i18nDefault,
      locale: 'zh',
    }
    const zhPrefixed = {
      rootPrefix: '../',
      cleanUrls: true,
      indexRoutes,
      i18n: i18nAllPrefixed,
      locale: 'zh',
    }

    const cases = [
      { opts: zhOpts, target: '/', params: undefined, expected: './index.html' },
      { opts: zhOpts, target: '/about', params: undefined, expected: './about.html' },
      { opts: zhOpts, target: '/en/about', params: undefined, expected: './en/about.html' },
      { opts: enOpts, target: '/', params: undefined, expected: '../en/index.html' },
      { opts: enClean, target: '/', params: undefined, expected: '../en/' },
      { opts: enOpts, target: '/about', params: undefined, expected: '../en/about.html' },
      { opts: enClean, target: '/about', params: undefined, expected: '../en/about/' },
      // Segment-boundary deduplication: /en/about does NOT double-prefix; /enterprise DOES prefix
      { opts: enOpts, target: '/en/about', params: undefined, expected: '../en/about.html' },
      { opts: enOpts, target: '/en/', params: undefined, expected: '../en/index.html' },
      { opts: enOpts, target: '/enterprise', params: undefined, expected: '../en/enterprise.html' },
      // Stripped indexRoutes lookup
      { opts: enOpts, target: '/docs', params: undefined, expected: '../en/docs/index.html' },
      { opts: enClean, target: '/docs', params: undefined, expected: '../en/docs/' },
      // Unlocalized routes bypass locale prefix
      {
        opts: enOpts,
        target: '/playground',
        params: undefined,
        expected: '../playground/index.html',
      },
      { opts: enClean, target: '/playground', params: undefined, expected: '../playground/' },
      // /404 localized by default, unlocalized when listed
      { opts: enOpts, target: '/404', params: undefined, expected: '../en/404.html' },
      { opts: enClean, target: '/404', params: undefined, expected: '../en/404.html' },
      { opts: zhPrefixed, target: '/404', params: undefined, expected: '../404.html' },
      { opts: zhPrefixed, target: '/', params: undefined, expected: '../zh/' },
      { opts: zhPrefixed, target: '/about', params: undefined, expected: '../zh/about/' },
      // Explicit asset extension not auto-prefixed
      { opts: enOpts, target: '/favicon.svg', params: undefined, expected: '../favicon.svg' },
      // Dynamic params + query + hash
      {
        opts: enClean,
        target: '/blog/[slug]?tab=1#top',
        params: { slug: 'hello' },
        expected: '../en/blog/hello/?tab=1#top',
      },
    ]

    for (const c of cases) {
      const rootBrowser = makeRootBrowserHref(c.opts)
      const childBrowser = makeChildBrowserHref(c.opts, c.opts.rootPrefix, c.opts.locale)
      expect(resolvePageHref(c.target, c.params, c.opts)).toBe(c.expected)
      expect(rootBrowser(c.target, c.params)).toBe(c.expected)
      expect(childBrowser(c.target, c.params)).toBe(c.expected)
    }

    // href.locale() tests
    const localeCases = [
      { opts: zhOpts, targetLocale: 'en', target: '/about', expected: './en/about.html' },
      { opts: zhOpts, targetLocale: 'en', target: '/', expected: './en/index.html' },
      { opts: enOpts, targetLocale: 'zh', target: '/en/about', expected: '../about.html' },
      { opts: enClean, targetLocale: 'zh', target: '/en/', expected: '../' },
      {
        opts: enOpts,
        targetLocale: 'en',
        target: '/playground',
        expected: '../playground/index.html',
      },
      { opts: enOpts, targetLocale: 'en', target: '/404', expected: '../en/404.html' },
      { opts: zhPrefixed, targetLocale: 'en', target: '/zh/docs', expected: '../en/docs/' },
      { opts: zhPrefixed, targetLocale: 'en', target: '/404', expected: '../404.html' },
    ]
    for (const c of localeCases) {
      const rootBrowser = makeRootBrowserHref(c.opts)
      const childBrowser = makeChildBrowserHref(c.opts, c.opts.rootPrefix, c.opts.locale)
      expect(resolveLocaleHref(c.targetLocale, c.target, undefined, c.opts)).toBe(c.expected)
      expect(rootBrowser.locale(c.targetLocale, c.target)).toBe(c.expected)
      expect(childBrowser.locale(c.targetLocale, c.target)).toBe(c.expected)
    }

    // Unknown locale rejected when i18n is configured
    expect(() => resolveLocaleHref('fr', '/about', undefined, zhOpts)).toThrow(
      /Unknown locale "fr"/,
    )
    expect(() => makeRootBrowserHref(zhOpts).locale('fr', '/about')).toThrow(/Unknown locale "fr"/)
    expect(() => makeChildBrowserHref(zhOpts, './', 'zh').locale('fr', '/about')).toThrow(
      /Unknown locale "fr"/,
    )
  })

  it('folds static href() and href.locale() with 0 B JS and preserves locale in inline/scope-isolation', async () => {
    const resolver = createMemoryResolver({
      '/src/components/NavChip.vue': `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const { slug } = defineProps<{ slug: string }>()
const homeUrl = href('/')
const zhHome = href.locale('zh', '/')
</script>
<template>
  <a class="chip" :data-home="homeUrl" :data-zh="zhHome" :href="href('/docs/[slug]', { slug })">{{ slug }}</a>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { href, ref } from '@vue-static-template/core'
import NavChip from '../components/NavChip.vue'
const show = ref(true)
const items = ref(['intro', 'api'])
const playUrl = href('/playground')
const enAbout = href.locale('en', '/about')
</script>
<template>
  <a class="play" :href="playUrl">Playground</a>
  <a class="en-about" :href="enAbout">About</a>
  <div v-if="show"><NavChip v-for="s in items" :key="s" :slug="s" /></div>
</template>`,
    })

    const enResult = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      cleanUrls: true,
      i18n: i18nDefault,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    expect(enResult.html).toContain('href="../playground/"')
    expect(enResult.html).toContain('href="../en/about/"')
    expect(enResult.html).toContain('data-home="../en/"')
    expect(enResult.html).toContain('data-zh="../"')
    expect(enResult.html).toContain('href="../en/docs/intro/"')
  })

  it('prunes dead reactive state referencing href.locale() cleanly', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      cleanUrls: true,
      i18n: i18nDefault,
      pageContext: { locale: 'zh', pathname: '/', route: '/' },
      resolver: createMemoryResolver({
        '/src/pages/index.vue': `<script setup lang="ts">
import { computed, href, ref } from '@vue-static-template/core'
const show = false
const slug = ref('a')
const target = computed(() => href.locale('en', '/docs/[slug]', { slug: slug.value }))
</script>
<template>
  <a v-if="show" :href="target">Dead</a>
  <a :href="href.locale('en', '/about')">Live</a>
</template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.scripts).toEqual([])
    expect(result.html).toContain('href="./en/about/"')
  })

  it('shares a single component JS module across locales when a child calls dynamic href() and href.locale()', async () => {
    const files = {
      '/src/components/RoutePicker.vue': `<script setup lang="ts">
import { computed, href, ref } from '@vue-static-template/core'
const slug = ref('guide')
const localUrl = computed(() => href('/docs/[slug]', { slug: slug.value }))
const enUrl = computed(() => href.locale('en', '/docs/[slug]', { slug: slug.value }))
function next() {
  slug.value = 'api'
}
</script>
<template>
  <a class="local" :href="localUrl">Local</a>
  <a class="en" :href="enUrl">EN</a>
  <button class="next" @click="next">Next</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import RoutePicker from '../components/RoutePicker.vue'
</script>
<template><RoutePicker /></template>`,
    }
    const resolver = createMemoryResolver(files)

    const zhPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      cleanUrls: true,
      i18n: i18nDefault,
      pageContext: { locale: 'zh', pathname: '/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })
    const enPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      cleanUrls: true,
      i18n: i18nDefault,
      pageContext: { locale: 'en', pathname: '/en/', route: '/' },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    const zhComp = zhPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/route-picker.js',
    )!
    const enComp = enPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/route-picker.js',
    )!
    expect(zhComp.code).toBe(enComp.code)
    expect(zhComp.code).toContain('__vstLocale')
    expect(zhPage.html).toContain('href="./docs/guide/"')
    expect(enPage.html).toContain('href="../en/docs/guide/"')
  })

  it('auto-falls back to singleLocaleRoutes in href() (both prefixDefaultLocale false and true) while href.locale() honors explicit target', () => {
    const indexRoutes = new Set(['/api'])
    const singleI18nDefault: PageI18nConfig = {
      defaultLocale: 'zh',
      locales: ['zh', 'en'],
      prefixDefaultLocale: false,
      unlocalizedRoutes: ['/playground'],
      singleLocaleRoutes: {
        '/api/': 'zh',
        '/api/[slug]': 'zh',
        '/en-only': 'en',
      },
    }
    const singleI18nPrefixed: PageI18nConfig = {
      ...singleI18nDefault,
      prefixDefaultLocale: true,
    }

    const makeRootBrowser = (opts: Parameters<typeof buildBrowserHrefHelperCode>[1]) =>
      new Function(`${buildBrowserHrefHelperCode('href', opts)}; return href;`)() as ((
        t: string,
        p?: Record<string, string | number>,
      ) => string) & {
        locale: (loc: string, t: string, p?: Record<string, string | number>) => string
      }

    const makeChildBrowser = (
      opts: Parameters<typeof buildBrowserHrefHelperWithPrefixParam>[1],
      rp: string,
      loc: string,
    ) => {
      const code = `${buildBrowserHrefHelperWithPrefixParam('__href', opts)}
return (rp, __vstLocale) => { ${buildBrowserHrefBindingLine('__href', 'rp', '__vstLocale')}; return href }`
      const factory = new Function(code)() as (
        r: string,
        l: string,
      ) => ((t: string, p?: Record<string, string | number>) => string) & {
        locale: (loc: string, t: string, p?: Record<string, string | number>) => string
      }
      return factory(rp, loc)
    }

    const enDefault = {
      rootPrefix: '../',
      cleanUrls: true,
      indexRoutes,
      i18n: singleI18nDefault,
      locale: 'en',
    }
    const zhDefault = {
      rootPrefix: './',
      cleanUrls: true,
      indexRoutes,
      i18n: singleI18nDefault,
      locale: 'zh',
    }
    const enPrefixed = {
      rootPrefix: '../',
      cleanUrls: true,
      indexRoutes,
      i18n: singleI18nPrefixed,
      locale: 'en',
    }

    const cases = [
      { opts: enDefault, target: '/api/', params: undefined, expected: '../api/' },
      { opts: enDefault, target: '/api', params: undefined, expected: '../api/' },
      {
        opts: enDefault,
        target: '/api/[slug]',
        params: { slug: 'core' },
        expected: '../api/core/',
      },
      { opts: zhDefault, target: '/en-only', params: undefined, expected: './en/en-only/' },
      { opts: enPrefixed, target: '/api/', params: undefined, expected: '../zh/api/' },
      {
        opts: enPrefixed,
        target: '/api/[slug]',
        params: { slug: 'core' },
        expected: '../zh/api/core/',
      },
      { opts: enPrefixed, target: '/playground', params: undefined, expected: '../playground/' },
    ]

    for (const c of cases) {
      const rootBrowser = makeRootBrowser(c.opts)
      const childBrowser = makeChildBrowser(c.opts, c.opts.rootPrefix, c.opts.locale)
      expect(resolvePageHref(c.target, c.params, c.opts)).toBe(c.expected)
      expect(rootBrowser(c.target, c.params)).toBe(c.expected)
      expect(childBrowser(c.target, c.params)).toBe(c.expected)
    }

    // Explicit href.locale() still honors the caller's targetLocale
    for (const opts of [enDefault, enPrefixed]) {
      const rootBrowser = makeRootBrowser(opts)
      const childBrowser = makeChildBrowser(opts, opts.rootPrefix, opts.locale)
      expect(resolveLocaleHref('en', '/api/', undefined, opts)).toBe('../en/api/')
      expect(rootBrowser.locale('en', '/api/')).toBe('../en/api/')
      expect(childBrowser.locale('en', '/api/')).toBe('../en/api/')
    }
  })
})
