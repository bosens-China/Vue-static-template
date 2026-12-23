# `create-vue-static`

Zero-interaction scaffolding CLI for Vue Static Template projects. Every template ships with ready-to-use AI guardrails (`AGENTS.md`), fast linting (`oxlint` + `vue-static check`), and route-aware TypeScript config (`.vue-static/**/*.d.ts`).

## Usage

```bash
pnpm create vue-static my-site --template minimal
pnpm create vue-static my-blog --template blog
```

When `<target-dir>` is provided, scaffolding completes immediately with no interactive prompts. Omitting `<target-dir>` falls back to lightweight `node:readline/promises` prompts on interactive TTYs and exits with a clear error in non-interactive environments.

## Options

| Flag                             | Description                                               |
| -------------------------------- | --------------------------------------------------------- |
| `-t, --template <minimal\|blog>` | Choose template (`minimal` by default).                   |
| `--pm <pnpm\|npm\|yarn>`         | Package manager used in printed commands and `AGENTS.md`. |
| `-f, --force`                    | Overwrite template files inside a non-empty directory.    |
| `-v, --version`                  | Show CLI version.                                         |
| `-h, --help`                     | Show usage help.                                          |

## Programmatic API

```ts
import { scaffoldProject } from 'create-vue-static'

const result = scaffoldProject({
  targetDir: './my-site',
  template: 'minimal',
  packageManager: 'pnpm',
})
```

## Generated scripts

Every project exposes a three-command workflow: `dev` (develop), `verify` (`check` → `typecheck` → `lint` → `build`, stops at the first failure) and `build`. `check` runs first because it also writes `.vue-static/routes.d.ts`, so `typecheck` works on a fresh clone without ever starting `vite dev`. No `prepare` / `postinstall` hook is added, keeping `install` fast and side-effect free. `verify` uses `pnpm <script>`, `npm run <script>` or `yarn run <script>` (`yarn check` is a yarn built-in).

## Templates

Both templates include a default `public/favicon.svg`; replace it with your own icon.

- `minimal`: `src/pages/layout.vue` (`usePage`, `href`), `src/pages/index.vue` (`definePageMeta`, `href`), `src/components/Counter.vue` (0 B erased scalar `ref` counter), and clean native CSS.
- `blog`: Markdown extension setup (`@vue-static-template/markdown`), `src/data/posts.ts` (`getPages`), two sample posts under `src/pages/blog/`, and `src/pages/search-index.json.ts` static JSON search index endpoint.

## License

[MIT](../../LICENSE)
