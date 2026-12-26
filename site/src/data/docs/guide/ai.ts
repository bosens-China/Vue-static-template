import type { DocEntry } from '../../doc-types'

export const aiDocs: DocEntry[] = [
  {
    slug: 'ai',
    group: '快速开始',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    title: '接入 AI 和 Agent Skill',
    summary:
      '使用 npx skills 一键安装官方 Agent Skill，配合线上 llms.txt 和单篇 Markdown，让 AI 写出的 .vue 一次通过编译。',
    sections: [
      {
        id: 'install-agent-skill',
        heading: '使用脚手架和 Agent Skill 初始化项目',
        paragraphs: [
          '新建项目推荐直接执行 `pnpm create vue-static my-site --template minimal`（纯静态 0 B JS，博客可用 `--template blog`，脚本/AI 调用可加 `--format json`），默认生成启用 `contentMappers`、包含 `.vue-static/**/*.d.ts` 和推荐约束的配置。编写代码时，建议要求 AI 优先使用 `usePage()`、`href()` 和 `definePaths()`，避免手动拼接 `rootPrefix` 或 `.html` 链接。',
          'AI 编程助手默认习惯生成带 `onMounted`、`reactive` 或 `v-on:` 的常规 Vue 代码，直接写入静态项目容易触发编译器红线。本仓库遵循开放 Agent Skills 规范，可通过 `npx skills` 一键安装到 Claude Code、Cursor、Codex、Antigravity 和 OpenCode 等工具中。',
        ],
        codes: [
          {
            lang: 'bash',
            title: '项目级安装（推荐，团队可通过 skills-lock.json 同步）',
            content: 'npx skills add bosens-China/Vue-static-template',
          },
          {
            lang: 'bash',
            title: '全局安装或指定编程工具（非交互）',
            content: `# 全局安装到当前用户目录，跨项目生效
npx skills add bosens-China/Vue-static-template -g

# 指定 Skill 名称和目标 AI 工具，跳过交互确认
npx skills add bosens-China/Vue-static-template --skill vue-static-template -a claude-code cursor -y`,
          },
          {
            lang: 'bash',
            title: '查看仓库 Skill、更新和团队恢复',
            content: `# 仅查看仓库提供的 Skill，不执行安装
npx skills add bosens-China/Vue-static-template --list

# 更新已安装的 Skill 到最新版本
npx skills update

# 团队成员拉取仓库后按 skills-lock.json 一键恢复
npx skills install`,
          },
        ],
        table: {
          headers: ['常用命令或参数', '作用说明'],
          rows: [
            [
              '`npx skills add bosens-China/Vue-static-template`',
              '交互式安装到当前项目，自动识别本机 AI 工具',
            ],
            ['`-g` 或 `--global`', '安装到用户全局目录，在所有项目中自动生效'],
            [
              '`-a` 或 `--agent <agents>`',
              "指定目标工具（如 `claude-code`、`cursor`、`codex`，或 `'*'` 表示全部）",
            ],
            ['`-s` 或 `--skill <name>`', '显式指定 Skill 名称（本仓库为 `vue-static-template`）'],
            ['`-l` 或 `--list`', '仅列出仓库内的可用 Skill 及其触发说明，不写入文件'],
            [
              '`npx skills update` 和 `install`',
              '分别用于更新已安装 Skill 和从 `skills-lock.json` 恢复团队依赖',
            ],
          ],
        },
      },
      {
        id: 'llms-txt-and-markdown',
        heading: '线上 llms.txt 和单篇 Markdown 文档',
        paragraphs: [
          '除离线 Skill 外，文档站在构建期还会同步输出精简目录、全量文本和每篇指南对应的 `.md` 文件，按需选择接入方式即可：',
        ],
        cards: {
          columns: 2,
          items: [
            {
              icon: 'i-lucide-bot',
              title: 'Agent Skill（离线红线）',
              badge: 'IDE / CLI 首选',
              tone: 'primary',
              description:
                '位于 `skills/vue-static-template/SKILL.md`，装入编程工具后自动触发红线校验与文档检索。',
            },
            {
              icon: 'i-lucide-list-tree',
              title: 'llms.txt（目录索引）',
              badge: '低上下文开销',
              tone: 'info',
              description:
                '精简文档目录，引导网页对话或轻量 AI 按当前任务只拉取需要的单篇 Markdown。',
              href: '../llms.txt',
              hrefLabel: '打开 llms.txt',
            },
            {
              icon: 'i-lucide-book-open',
              title: 'llms-full.txt（全量合并）',
              badge: '单文件上下文',
              tone: 'neutral',
              description:
                '将全部指南、语法清单和 API 参考合并为一份纯文本，适合长上下文一次性导入。',
              href: '../llms-full.txt',
              hrefLabel: '打开 llms-full.txt',
            },
            {
              icon: 'i-lucide-file-text',
              title: '单篇 Markdown 端点',
              badge: '按篇直取',
              tone: 'neutral',
              description:
                '每篇指南、组件、Hooks 和 API 页面均同步产出干净 `.md` 文件，路径为 `docs/<slug>.md`、`components/<slug>.md`、`use/<slug>.md` 与 `api/<slug>.md`。',
            },
          ],
        },
      },
      {
        id: 'generate-your-own-llms',
        heading: '给自己的静态站加上 llms.txt',
        paragraphs: [
          '如果用 Vue Static Template 搭建产品文档站，配合插件的 `files` 选项（或在 `src/pages/llms.ts` 默认导出文件映射），十来行代码就能在构建时同步产出 `llms.txt` 和单篇 `.md`。',
        ],
        code: {
          lang: 'ts',
          title: 'vite.config.ts：用 files 自动生成 llms.txt',
          content: `import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'
import { vueStatic, type StaticFilesMap } from 'vite-plugin-vue-static'

function buildMyLlmsFiles(): StaticFilesMap {
  const index = [
    '# My Docs Site',
    '',
    '> 面向开发者的产品文档站点',
    '',
    '- [快速开始](https://example.com/docs/getting-started.md)',
  ].join('\\n')

  return {
    'llms.txt': index,
    'docs/getting-started.md': '# 快速开始\\n\\n安装并运行构建。\\n',
  }
}

export default defineConfig({
  plugins: [UnoCSS(), vueStatic({ files: () => buildMyLlmsFiles() })],
})`,
        },
      },
    ],
  },
]
