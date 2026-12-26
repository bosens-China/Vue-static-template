import type { DocEntry } from '../../doc-types'

const BADGE =
  'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'

export const deployRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-deploy',
    group: '实用 Recipes',
    badgeClass: BADGE,
    title: '子目录部署与排查意外 JS',
    summary:
      '部署到 GitHub Pages 或任意子目录时只需决定要不要写 base；页面里冒出不该有的 JS 时，按 DevTools、reportStatic、strictStatic 三步定位并修复。',
    sections: [
      {
        id: 'recipe-deploy-base',
        heading: '部署到 GitHub Pages 或子目录',
        paragraphs: [
          '默认情况下（不设 Vite `base`），插件按页面目录深度生成相对路径（`./`、`../`），产物放在任何子目录甚至双击打开都能正常加载。所以大多数站点**不需要配置 `base`**。',
          '只有两种情况需要显式设置：一是需要稳定的绝对资源地址（挂 CDN）；二是要在 HTML 中输出绝对的规范链接，此时请同时设置插件的 `site`。用环境变量切换，本地开发和线上互不干扰。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts',
          content: `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  // 本地不设，CI 里传 SITE_BASE=/my-repo/
  base: process.env.SITE_BASE || undefined,
  plugins: [
    vueStatic({
      cleanUrls: true,
      site: 'https://example.github.io/my-repo',
    }),
  ],
})`,
        },
        tip: {
          title: '链接和静态资源怎么写才不会出错',
          body: '站内页面链接一律用 href()，非页面静态资源（JSON、pagefind 等）用 usePage().rootPrefix 拼接。不要写以 / 开头的绝对路径，它在子目录部署时会指向域名根。',
        },
      },
      {
        id: 'recipe-deploy-actions',
        heading: 'GitHub Actions 示例',
        paragraphs: [],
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
        bullets: [
          '`pnpm verify` 依次执行 `check`、`typecheck`、`lint` 和 `build`，把它放在发布步骤之前，坏链接和语法红线会在 CI 里拦住。脚手架已内置该脚本。',
          '`404.vue` 会输出为 `404.html`，GitHub Pages 会自动用它作为未命中页面。',
        ],
      },
      {
        id: 'recipe-unexpected-js',
        heading: '页面里出现了不该有的 JS：三步定位',
        paragraphs: [],
        badge: '诊断优先',
        steps: [
          {
            title: '1. 开发期看 DevTools',
            badge: 'vite dev',
            description:
              '打开 `<base>__vue-static/` 面板，按页面查看组件档位（`static`、`erased`、`runtime`）和触发共享内核的原因（行号与符号）。点击源码位置可以直接在编辑器里打开对应文件。注意这里的体积是开发期估算，最终以生产构建为准。',
          },
          {
            title: '2. 构建期看 reportStatic',
            badge: 'vite build',
            description:
              '开启 `reportStatic: true`，构建末段会逐页打印「页面 → layout.vue → 子组件」的客户端 JS 归因链。想确认某页到底是被谁拖进脚本，看这条链最直接。',
          },
          {
            title: '3. 用 strictStatic 守住底线',
            badge: 'CI 门禁',
            description:
              '对必须零脚本的页面开启 `strictStatic`，匹配页面一旦产出编译客户端 JS 或正文可执行 `<script>` 就报 `STRICT_STATIC_VIOLATION`（不误伤 `index.html` 壳层里的主题防闪烁内联脚本，且 `vite build` 与 `vue-static check --full` 判定一致）。需要更细的策略时，用 `diagnostics.rules` 单独调整级别，它的优先级高于 `strictStatic`。',
          },
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：只对内容页做零脚本门禁（rules 行按需启用）',
          content: `vueStatic({
  reportStatic: true,
  strictStatic: ['blog/**', 'about.html'],
  // 想临时降级为警告：diagnostics.rules 优先于 strictStatic
  diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'warn' } },
})`,
        },
      },
      {
        id: 'recipe-unexpected-js-fix',
        heading: '常见原因与修法',
        paragraphs: [],
        table: {
          headers: ['现象', '原因', '修法'],
          rows: [
            [
              '页面带了共享内核（约 3.7 KB gzip）',
              '`ref` 持有对象、数组、`Map` 或 `Set`，或用了 `watch`、`watchEffect`、外部 `useXxx`',
              '对象只会整体替换时用 `shallowRef`；能用 `computed` 或构建期数据表达的，改成它们',
            ],
            [
              '页面本不该有脚本，却出现了 `<script>`',
              '布局或子组件里带了事件绑定或响应式状态',
              '用 `reportStatic` 找到那个组件，把交互收进叶子组件；纯展示改用原生 `<details>`、`popover`',
            ],
            [
              '出现意外的 `assets/js/vendor/*.js`',
              '构建期库与浏览器库混在同一个 `.ts` 模块',
              '拆成 `src/data/`（构建期）和 `src/utils/`（浏览器）两个模块，见 [远程 API 和第三方浏览器库](./recipe-browser-libs.html)',
            ],
          ],
        },
      },
    ],
  },
]
