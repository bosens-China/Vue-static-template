import type { DocEntry } from '../../doc-types'

export const aiDocs: DocEntry[] = [
  {
    slug: 'ai',
    group: '快速开始',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: '接入 AI 和 Agent Skill',
    summary:
      '安装官方 Agent Skill，配合线上 llms.txt 与结构化自检命令，让 AI 编程助手写出的 .vue 一次通过编译。',
    sections: [
      {
        id: 'cli-self-check',
        heading: '结构化自检与零交互脚手架',
        paragraphs: [
          '创建与修改代码后，让 AI 直接执行无交互脚手架与 JSON 诊断命令。每条编译诊断都附带源码定位、错误码、修复提示与文档链接，支持一轮自愈。',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'cli-json',
            content: `# 非交互脚手架，返回结构化 JSON
pnpm create vue-static my-site --template minimal --format json

# 全量静态校验（含批量路由、资源链接与外部宏导入检查）
pnpm exec vue-static check --full --format json`,
          },
        ],
        tip: {
          title: '统一提交前门禁',
          body: '脚手架内置的 `pnpm verify` 会顺序执行 `vue-static check`、`tsc --noEmit --runExternalCode`、`oxlint` 和 `vite build`，建议将其写入项目的 `AGENTS.md`。',
        },
      },
      {
        id: 'install-agent-skill',
        heading: 'Agent Skill 与线上 llms.txt',
        paragraphs: [
          'AI 助手默认习惯生成带 `onMounted`、`reactive` 或裸 `<script>` 的常规 Vue 代码。安装仓库内置的薄层 Agent Skill，可让 Claude Code、Cursor、Codex、Antigravity 等工具自动遵守语法红线并按需拉取文档。',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'skills-add',
            content: `# 项目级安装（推荐，可随 skills-lock.json 团队同步）
npx skills add bosens-China/Vue-static-template

# 全局安装或非交互指定工具
npx skills add bosens-China/Vue-static-template -g
npx skills add bosens-China/Vue-static-template --skill vue-static-template -a claude-code cursor -y`,
          },
        ],
        table: {
          headers: ['文档与入口', '适用方式', '直达地址'],
          rows: [
            [
              '`skills/vue-static-template/SKILL.md`',
              'IDE / CLI 离线高频红线与校验入口',
              '随 `npx skills add` 安装',
            ],
            [
              '`llms.txt`',
              '精简目录索引，引导 AI 按当前任务拉取单篇文档',
              '[打开 llms.txt](../llms.txt)',
            ],
            [
              '`llms-full.txt`',
              '全量合并纯文本，适合长上下文一次性导入',
              '[打开 llms-full.txt](../llms-full.txt)',
            ],
            [
              '单篇 `.md` 端点',
              '按篇直取干净 Markdown（`docs/<slug>.md`、`api/<slug>.md`、`hooks/<slug>.md`、`lulu/<slug>.md`）',
              '[插件 files 选项](../api/vite-plugin.html)',
            ],
          ],
        },
      },
      {
        id: 'canonical-rules',
        heading: 'AI 编写高频红线速查',
        paragraphs: [
          'Vue Static Template 坚持单一规范写法，避免 AI 在多种风格之间摇摆。下表汇总最常触发编译期拦截的规则：',
        ],
        table: {
          headers: ['约束项', '唯一推荐写法', '禁止写法'],
          rows: [
            [
              '脚本与样式块',
              '`<script setup lang="ts">` + 原生 `<style scoped>`',
              '裸 `<script>`、Options API、JSX、SCSS/Less',
            ],
            [
              '运行时符号导入',
              '从 `vite-plugin-vue-static` 导入 `ref` / `computed` / `watch` / `href`',
              '从 `vue` 导入运行时符号（仅允许 `import type`）',
            ],
            [
              '事件绑定',
              '`@click="handleClick"` 或 `@click="select(item)"`',
              '模板内联赋值或匿名箭头函数',
            ],
            [
              '状态与初始化',
              '`ref()` + 顶层代码 + `watchEffect()`',
              '`reactive()`、`onMounted()` 等生命周期钩子',
            ],
            [
              '站内链接',
              "`href('/docs/[slug]', { slug })` + `usePage()`",
              '手拼相对 `.html` 路径或硬编码 `rootPrefix`',
            ],
          ],
        },
      },
    ],
  },
]
