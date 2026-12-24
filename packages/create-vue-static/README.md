# `create-vue-static`

Vue Static Template 零运行时依赖脚手架 CLI。每个模板内置面向 AI 编程助手的 `AGENTS.md`、`oxlint` + `vue-static check` 校验配置，以及启用 TypeScript 7.1 `contentMappers` 并包含 `.vue-static/**/*.d.ts` 的路由感知 `tsconfig.json`。

## 快速使用

```bash
pnpm create vue-static my-site --template minimal
pnpm create vue-static my-blog --template blog
```

传入目标目录 `<target-dir>` 后立即零交互完成创建。省略目录时，在交互式终端中回退为轻量 `node:readline/promises` 引导；在非交互环境中给出清晰错误提示并退出。

## 命令行选项

| 选项                             | 说明                                                        |
| -------------------------------- | ----------------------------------------------------------- |
| `-t, --template <minimal\|blog>` | 选择模板（默认 `minimal`）。                                |
| `--pm <pnpm\|npm\|yarn>`         | 指定输出指引与 `AGENTS.md` 中使用的包管理器。               |
| `--format <text\|json>`          | 指定输出格式：`text`（默认）或面向脚本/AI 的结构化 `json`。 |
| `-f, --force`                    | 允许在非空目录中覆盖写入模板文件。                          |
| `-v, --version`                  | 查看 CLI 版本号。                                           |
| `-h, --help`                     | 查看帮助信息。                                              |

## 编程式调用

```ts
import { scaffoldProject } from 'create-vue-static'

const result = scaffoldProject({
  targetDir: './my-site',
  template: 'minimal',
  packageManager: 'pnpm',
})
```

## 生成的项目脚本

模板统一提供 `dev`、`verify` 和 `build` 三条日常命令，对接标准 Vite 工具链：

- `verify` 按 `check`（`vue-static check --full`）→ `typecheck`（原生 TS 7.1 `tsc --noEmit --runExternalCode`）→ `lint`（`oxlint .`）→ `build`（`vite build`）顺序执行，遇到首处失败即中止。
- `check` 优先运行并同步写出 `.vue-static/routes.d.ts`，同时 `tsconfig.json` 已配置 `"contentMappers": [{ "package": "vite-plugin-vue-static" }]`，冷启动无需先起 `vite dev` 即可通过 `typecheck`。
- 不注入 `prepare` 或 `postinstall` 钩子，保持依赖安装快速、无副作用；`yarn` 环境下自动生成 `yarn run check`（避开内置 `yarn check`）。

## 模板说明

两个模板均附带默认 `public/favicon.svg`，按需替换为自己的站点图标即可：

- `minimal`：纯静态 0 B JS 起步模板，包含 `src/pages/layout.vue`（`usePage`、`href`）、`src/pages/index.vue`（`definePageMeta`、`href`）和简洁原生 CSS，按需再引入 `ref` / `computed` 实现局部交互。
- `blog`：包含 `@vue-static-template/markdown` 配置、`src/data/posts.ts`（`getPages`）、`src/pages/blog/` 示例文章，以及 `src/pages/search-index.json.ts` 静态 JSON 搜索索引端点。

## License

[MIT](https://github.com/bosens-China/Vue-static-template/blob/master/LICENSE)
