export type HomeLocale = 'zh' | 'en'

export function normalizeLocale(locale?: string): HomeLocale {
  return locale === 'en' ? 'en' : 'zh'
}

export interface PortalLinks {
  home: string
  localeSwitch: string
  github: string
  llms: string
  framework: string
  frameworkGuide: string
  frameworkApi: string
  frameworkPlayground: string
  lulu: string
  luluStart: string
  luluTheming: string
  hooks: string
  hooksOverview: string
  hooksStore: string
  hooksDom: string
  packages: readonly string[]
}

export const GITHUB_REPO_URL = 'https://github.com/bosens-China/Vue-static-template'

export function createPortalLinks(
  rootPrefix: string,
  locale: HomeLocale,
  alternateHref?: string,
): PortalLinks {
  const base = rootPrefix.endsWith('/') ? rootPrefix : `${rootPrefix}/`
  const loc = locale === 'en' ? `${base}en/` : base
  const fallbackSwitch = locale === 'en' ? base : `${base}en/`

  return {
    home: loc,
    localeSwitch: alternateHref || fallbackSwitch,
    github: GITHUB_REPO_URL,
    llms: `${base}llms.txt`,
    framework: `${loc}framework/`,
    frameworkGuide: `${loc}framework/docs/introduction.html`,
    frameworkApi: `${loc}framework/api/`,
    frameworkPlayground: `${loc}framework/playground/`,
    lulu: `${loc}lulu/`,
    luluStart: `${loc}lulu/getting-started.html`,
    luluTheming: `${loc}lulu/theming.html`,
    hooks: `${loc}hooks/`,
    hooksOverview: `${loc}hooks/overview.html`,
    hooksStore: `${loc}hooks/store.html`,
    hooksDom: `${loc}hooks/dom.html`,
    packages: [
      `${loc}framework/api/node.html`,
      `${loc}framework/api/core.html`,
      `${loc}framework/api/markdown.html`,
      `${loc}framework/docs/quick-start.html`,
    ],
  }
}
