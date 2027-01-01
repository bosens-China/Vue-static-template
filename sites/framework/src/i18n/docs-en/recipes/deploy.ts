import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const deployRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-deploy',
    ...enDocMeta['recipe-deploy']!,
    sections: [
      {
        id: 'recipe-deploy-base',
        heading: 'GitHub Pages & Subpath Deployments',
        paragraphs: [
          'When Vite `base` is unset, every generated asset link is relative (`./`, `../`), working under any subdirectory out of the box. Pass `base` via an environment variable and configure `site` only when deploying to a CDN or emitting canonical URLs.',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  base: process.env.SITE_BASE || undefined,
  plugins: [
    vueStatic({
      cleanUrls: true,
      site: 'https://example.github.io/my-repo',
    }),
  ],
})`,
        },
        bullets: [
          'Use `href()` for internal page links and `usePage().rootPrefix` for non-page assets (JSON, Pagefind)—never hardcode root `/` paths.',
          '`404.vue` emits `404.html`, which GitHub Pages serves automatically for missing routes.',
        ],
      },
      {
        id: 'recipe-deploy-actions',
        heading: 'GitHub Actions Workflow',
        paragraphs: [
          'Run `pnpm verify` before uploading the artifact; it runs `check`, `typecheck`, `lint`, and `vite build` in one pass with no redundant `pnpm build`.',
        ],
        code: {
          lang: 'yaml',
          title: '.github/workflows/deploy.yml',
          content: `name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm verify
        env:
          SITE_BASE: /my-repo/
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4`,
        },
      },
      {
        id: 'recipe-deploy-nginx-edge',
        heading: 'Nginx, Cloudflare Pages & Vercel',
        paragraphs: [
          'When serving `dist/` from Nginx, configure `try_files` for `cleanUrls` fallback and long-lived immutable cache headers on hashed `assets/`.',
        ],
        code: {
          lang: 'nginx',
          title: 'nginx.conf',
          content: `server {
  listen 80;
  root /var/www/site/dist;
  error_page 404 /404.html;

  location / {
    try_files $uri $uri.html $uri/index.html =404;
  }

  location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
  }
}`,
        },
        table: {
          headers: ['Host', 'Build Command', 'Output Dir', 'Notes'],
          rows: [
            [
              'Cloudflare Pages',
              '`pnpm build`',
              '`dist`',
              'Native support for `404.html` and `cleanUrls`',
            ],
            [
              'Vercel',
              '`pnpm build`',
              '`dist`',
              'Choose Framework Preset: Other; recognizes `404.html`',
            ],
          ],
        },
      },
      {
        id: 'recipe-unexpected-js',
        heading: 'Auditing Unexpected JS (DevTools, reportStatic, strictStatic)',
        paragraphs: [
          'If a static page unexpectedly emits a `<script>` tag: open `/__vue-static/` in dev to inspect component tiers, enable `reportStatic` in build config to print the attribution chain (page → layout → component), and enforce `strictStatic` in CI.',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `vueStatic({
  reportStatic: true,
  strictStatic: ['blog/**', 'about.html'],
  // Downgrade temporarily if needed: diagnostics.rules overrides strictStatic
  // diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'warn' } },
})`,
        },
        table: {
          headers: ['Symptom', 'Likely Cause', 'Fix'],
          rows: [
            [
              'Shared Proxy kernel included (~3.7 KB gzip)',
              '`ref` holds an object/array/`Map`/`Set`, or uses `watch` / external `useXxx`',
              'Use `shallowRef` when replacing objects whole; use `computed` or build data for display',
            ],
            [
              'Pure content page emits `<script>`',
              'Layout or child component contains event handlers or reactive state',
              'Find the source via `reportStatic` and push state down to leaf islands; use `<details>`/`popover` for overlays',
            ],
            [
              'Unexpected `vendor/*.js` chunk',
              'Build-only libs mixed with browser helpers in one `.ts` file',
              'Split into `src/data/` and `src/utils/` (see [Browser Libraries](./recipe-browser-libs.html))',
            ],
          ],
        },
      },
    ],
  },
]
