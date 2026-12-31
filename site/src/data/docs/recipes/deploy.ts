import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const deployRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-deploy',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '部署与排查意外 JS',
    summary:
      '覆盖 GitHub Pages（SITE_BASE）、Nginx 和 Cloudflare Pages / Vercel 部署配置，以及 reportStatic / strictStatic 零脚本门禁排查。',
    sections: [
      {
        id: 'recipe-deploy-base',
        heading: 'GitHub Pages 与子目录部署',
        paragraphs: [
          '默认不设 Vite `base` 时，产物全部使用相对路径（`./`、`../`），放到任意子目录都能直接访问。只有部署在 CDN 或需要绝对规范链接时，才通过环境变量传入 `base` 并配置插件的 `site`。',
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
          '站内跳转一律用 `href()`，非页面资源（JSON、Pagefind）用 `usePage().rootPrefix` 拼接，避免写死 `/` 绝对路径。',
          '`404.vue` 会输出为 `404.html`，GitHub Pages 会自动将其用作未命中页。',
        ],
      },
      {
        id: 'recipe-deploy-actions',
        heading: 'GitHub Actions 工作流',
        paragraphs: [
          '在发布前执行 `pnpm verify`（串联 `check`、`typecheck`、`lint` 与 `build`），可在 CI 阶段拦截坏链与语法问题。',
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
      - run: pnpm build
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
        heading: 'Nginx 与 Cloudflare Pages / Vercel',
        paragraphs: [
          'Nginx 托管纯静态 `dist/` 目录时，只需配合 `cleanUrls` 回退 `index.html`，并对带哈希的静态资产设置长期强缓存。',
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
          headers: ['托管平台', '构建命令', '输出目录', '备注'],
          rows: [
            ['Cloudflare Pages', '`pnpm build`', '`dist`', '原生支持 `404.html` 与 `cleanUrls`'],
            ['Vercel', '`pnpm build`', '`dist`', 'Framework Preset 选 Other，默认识别 `404.html`'],
          ],
        },
      },
      {
        id: 'recipe-unexpected-js',
        heading: '排查意外 JS（DevTools、reportStatic、strictStatic）',
        paragraphs: [
          '发现纯展示页意外带了 `<script>` 时，按以下顺序快速定位：先打开开发期 `/__vue-static/` 面板查看组件档位，再在构建配置中开启 `reportStatic` 打印「页面 → 布局 → 子组件」归因链，最后用 `strictStatic` 守住 CI 底线。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `vueStatic({
  reportStatic: true,
  strictStatic: ['blog/**', 'about.html'],
  // 如需临时降级告警：diagnostics.rules 优先级高于 strictStatic
  // diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'warn' } },
})`,
        },
        table: {
          headers: ['现象', '常见原因', '修法'],
          rows: [
            [
              '带了共享内核（约 3.7 KB gzip）',
              '`ref` 持有对象/数组/`Map`/`Set`，或使用了 `watch`/外部 `useXxx`',
              '整体替换对象时改用 `shallowRef`；纯展示改用 `computed` 或构建期数据',
            ],
            [
              '纯内容页产出 `<script>`',
              '布局或子组件中含事件绑定或响应式状态',
              '用 `reportStatic` 找到源头并下沉至叶子组件；浮层改用原生 `<details>`/`popover`',
            ],
            [
              '出现意外的 `vendor/*.js`',
              '构建期库与浏览器工具混写在同一 `.ts` 文件',
              '拆分至 `src/data/` 与 `src/utils/`，见 [远程 API 与浏览器库](./recipe-browser-libs.html)',
            ],
          ],
        },
      },
    ],
  },
]
