# Changelog

## [0.20.1](https://github.com/bosens-China/Vue-static-template/compare/v0.20.0...v0.20.1) (2026-12-24)


### Bug Fixes

* **vite-plugin:** batch Content Mapper route snapshots, surface internal diagnostics, and document --runExternalCode ([cd40928](https://github.com/bosens-China/Vue-static-template/commit/cd409282cf7cd0e86dd95025ef3704c1a2d03494))

## [0.20.0](https://github.com/bosens-China/Vue-static-template/compare/v0.19.0...v0.20.0) (2026-12-24)


### Features

* **cli,diagnostics:** enforce missing plugin check, JSON CLI errors, and diagnostic rule validation ([77ded0a](https://github.com/bosens-China/Vue-static-template/commit/77ded0a77addcabd58c1a27b9a84a17709be914c))
* **core:** add Content Mapper span normalization and editor tolerance mode ([1bff8f3](https://github.com/bosens-China/Vue-static-template/commit/1bff8f3eb4b1a188a4462ba139b0c878abec50e3))
* **create-vue-static:** add --format json, 0 B JS minimal template, and streamlined AGENTS.md ([7c0615e](https://github.com/bosens-China/Vue-static-template/commit/7c0615e351cf08075f510e3546ebade19351712a))
* integrate TS 7.1 content mapper across vite-plugin, site, scaffold, and docs ([e5e86bc](https://github.com/bosens-China/Vue-static-template/commit/e5e86bcb3bdaba62b550dda43cd0fed7419c9a6b))
* **vite-plugin:** add TypeScript 7.1 content mapper and ./tools sub-entry ([c8addcf](https://github.com/bosens-China/Vue-static-template/commit/c8addcf25b83b68a073bbac9a9eba4712279f5a8))


### Bug Fixes

* **cli,diagnostics,markdown:** harden typecheck PWD, json stdout isolation, watch tests, rule validation, and docs ([2c4392b](https://github.com/bosens-China/Vue-static-template/commit/2c4392b1acb346c26fdc124549b074061815a1bb))
* **core:** harden tolerant virtual TS parsing, explicit span exactness, and raw import hoisting ([b39e482](https://github.com/bosens-China/Vue-static-template/commit/b39e4829c1f999a722957819b3ea95cecdaf4fc5))
* **markdown,core:** harden HTML sanitizer, restore web-global 2-hop parity, clean content exports ([f5e9dd7](https://github.com/bosens-China/Vue-static-template/commit/f5e9dd7b7d8949ce175f481a81823249d553634b))
* **markdown,vite-plugin:** wire markdown diagnosticCodes, pass through span.exact, and tighten watch cache assertions ([efd9380](https://github.com/bosens-China/Vue-static-template/commit/efd93800555a6d2f970052056024c0c6ab8d46d6))
* **markdown:** harden html sanitizer stack and collision-free code placeholders ([ea74ad5](https://github.com/bosens-China/Vue-static-template/commit/ea74ad5317a302e46f9dab4cceb8dd6b6135814b))
* **markdown:** isolate custom disk cache subdir, verify ownership on trim, and enforce UTF-8 byte limit ([400e20f](https://github.com/bosens-China/Vue-static-template/commit/400e20ffc7334a2be3411cefb3a066b71141f575))
* resolve watch-mode route shadowing, tolerant slot/regex handling, and doc drift ([548e35a](https://github.com/bosens-China/Vue-static-template/commit/548e35af3481f6bdf3590e27d3d9cbe4c5cf4d0f))
* **scaffold,use,ci:** add @vue/reactivity peer/devDep and pin CI line-audit release checksum ([b6d6d82](https://github.com/bosens-China/Vue-static-template/commit/b6d6d825e68263239c7d104f2d62e31aaa623028))
* **vite-plugin,create-vue-static:** harden content mapper, diagnostics rules, JSON CLI, and full watch ([b78abe0](https://github.com/bosens-China/Vue-static-template/commit/b78abe0d5a38fb1f98f124071aa644a1f36120ae))
* **vite-plugin:** canonicalize non-existent paths via nearest existing ancestor ([7afa5be](https://github.com/bosens-China/Vue-static-template/commit/7afa5bed7be12a62d55b94ff46e9b148d71f355c))
* **vite-plugin:** resolve Ponytail audit items [#2](https://github.com/bosens-China/Vue-static-template/issues/2), [#6](https://github.com/bosens-China/Vue-static-template/issues/6), [#10](https://github.com/bosens-China/Vue-static-template/issues/10)b, [#11](https://github.com/bosens-China/Vue-static-template/issues/11)b, [#12](https://github.com/bosens-China/Vue-static-template/issues/12), [#13](https://github.com/bosens-China/Vue-static-template/issues/13), [#14](https://github.com/bosens-China/Vue-static-template/issues/14) ([2eb79cd](https://github.com/bosens-China/Vue-static-template/commit/2eb79cd79ad8531ca7c96c5f4e2f8db75139afa6))
* **vite-plugin:** symlink typecheck mapping, compact inspect JSON, and missing-plugin enforcement ([e50131c](https://github.com/bosens-China/Vue-static-template/commit/e50131c0be789bfdb089c36347b1215b723376fa))


### Performance Improvements

* **core:** optimize web-global eval trap and prune dead typecheck/helper code ([53a4f38](https://github.com/bosens-China/Vue-static-template/commit/53a4f38475f253d936f85fc39f268f8e0e9439b6))

## [0.19.0](https://github.com/bosens-China/Vue-static-template/compare/v0.18.0...v0.19.0) (2026-12-23)


### Features

* **core:** support v-pre directive and CompilePageOptions.inlineSource ([0cfc983](https://github.com/bosens-China/Vue-static-template/commit/0cfc983724690ed7ec490266f70880723f333da9))
* **images:** add opt-in local image dimensions auto-fill and diagnostics ([3a44dfa](https://github.com/bosens-China/Vue-static-template/commit/3a44dfa3077bdebd6affa9d507d9cdbb976be154))
* **markdown:** cache components/containers pipeline, align getPages/transformPage render cache, dedupe frontmatter validation, add opt-in disk cache ([3fec7ef](https://github.com/bosens-China/Vue-static-template/commit/3fec7efbf92559dea350971538018cc2b3317703))
* **markdown:** support compile-time component and custom container mapping ([2915caa](https://github.com/bosens-China/Vue-static-template/commit/2915caa40d55987e7202e8c8d4374b278de270e5))
* **vite-plugin:** add opt-in build, check, and inspect phase timings ([b4262d6](https://github.com/bosens-China/Vue-static-template/commit/b4262d685245dd827009f2b60701f22500221173))
* **vite-plugin:** add structured dev error overlay and check --watch CLI ([a0bd9e3](https://github.com/bosens-China/Vue-static-template/commit/a0bd9e3b852822db0663bee4866cc266e7720c90))
* **vite-plugin:** support virtual SFC output in ContentTransformResult ([2cbad85](https://github.com/bosens-China/Vue-static-template/commit/2cbad85f14fef7ce779ae8102171d0eb0c725587))


### Bug Fixes

* **core:** buffer pre-hydration props, retry failed lazy loads, and align interaction hydration targets ([6d25a31](https://github.com/bosens-China/Vue-static-template/commit/6d25a3120dbe6f3362c89dbfbf76fc9e63210b03))
* **core:** harden hydrateOnInteraction event replay and form control preservation ([76cef61](https://github.com/bosens-China/Vue-static-template/commit/76cef616e1d8fd3ae6fa0367cec297e1f327014e))
* **create-vue-static:** reuse shared posts data module in blog search index ([c8b27b6](https://github.com/bosens-China/Vue-static-template/commit/c8b27b6086e84d946c7b1fc6f708de97e8d1b23d))
* resolve v0.19 review edge cases for image dimensions, dev overlay, check watch, and hydration ([705ee37](https://github.com/bosens-China/Vue-static-template/commit/705ee37046fe091656e3de514b473fea5fd537ce))
* **typecheck:** align compiler and vue-static typecheck parity ([43b47f7](https://github.com/bosens-China/Vue-static-template/commit/43b47f7c50f4f7bca0bf01c74a9617b95a1bac2e))
* **vite-plugin:** ignore Vite temp config files in check --watch ([402d37f](https://github.com/bosens-China/Vue-static-template/commit/402d37f5aa508ab11ec035ce8236167a0316e316))


### Performance Improvements

* **markdown:** add bounded internal cache for frontmatter and rendered body ([a84b364](https://github.com/bosens-China/Vue-static-template/commit/a84b3644733715aec9dcdbd510b237949a4b842b))

## [0.18.0](https://github.com/bosens-China/Vue-static-template/compare/v0.17.0...v0.18.0) (2026-12-23)


### Features

* add defineModel core subset, Vue 3.5 lazy hydration, composable probing, and batch/template-clone optimizations ([71c0aff](https://github.com/bosens-China/Vue-static-template/commit/71c0affe0ef81023e740db3a62675f1540abe0b6))
* add vue-static typecheck CLI, hydrateOnInteraction, and barrel/dev fixes ([5fb44e8](https://github.com/bosens-China/Vue-static-template/commit/5fb44e80638d28c451751c6dc143fdc31bc5298b))
* add Wave 1 compiler, reactivity, hooks, diagnostics, and oxlint plugin enhancements ([ed8d4ce](https://github.com/bosens-China/Vue-static-template/commit/ed8d4ce3af75a0c311740841e3e82dae7caccc98))
* **core:** add internal effectScope and DomBlock primitives with scope-aware cleanup ([0d3bd13](https://github.com/bosens-China/Vue-static-template/commit/0d3bd13beef159f7cee20ded73d5d895859c585e))
* **core:** support single-root stateful child components in dynamic v-if and v-for blocks ([1f141d0](https://github.com/bosens-China/Vue-static-template/commit/1f141d0fa997bb0a4d2275a2be7e8b37db5d4175))
* **use:** add optional @vue-static-template/use hooks package ([7fe8d73](https://github.com/bosens-China/Vue-static-template/commit/7fe8d73d8a7a9d4c226486f683aa4514f9f3d4bc))
* **use:** refine useAsyncAction context signature and harden DOM and state hooks ([65a401b](https://github.com/bosens-China/Vue-static-template/commit/65a401b7a8ed4dfafcd97a8b172cda2656c6032b))


### Bug Fixes

* **core:** fix batch watcher/nextTick ordering, member-chain .value unref, dynamic mount codegen, and async macro diagnostics ([441d329](https://github.com/bosens-China/Vue-static-template/commit/441d3294fe7acce85e3218b2154d509ee7eeb6ec))
* **core:** harden dynamic mount, fallthrough, reactivity, probing, and ambient types ([7136c49](https://github.com/bosens-China/Vue-static-template/commit/7136c4998951ee267d69a4d28db7a07961f8e152))
* **vite-plugin:** strip __vitePreload from reportStatic, recover per-page INVALID_FRONTMATTER in check --full, and fix onWatcherCleanup inspect hints ([a9e2ca6](https://github.com/bosens-China/Vue-static-template/commit/a9e2ca66265f28069a9fe686fa64cb23dd429767))


### Performance Improvements

* **vite-plugin:** add explicit build dependency graph and bounded concurrent page compilation ([7a267af](https://github.com/bosens-China/Vue-static-template/commit/7a267afe0c9fd9da6112a233b11bee2ceedf15b8))

## [0.17.0](https://github.com/bosens-China/Vue-static-template/compare/v0.16.0...v0.17.0) (2026-12-22)


### Features

* **vite-plugin:** add LARGE_PAGE_SCRIPT audit and expand LARGE_INLINE_DATA to local modules ([44f36e5](https://github.com/bosens-China/Vue-static-template/commit/44f36e5fe69e58b77090c4f044b0b89f569173ca))


### Bug Fixes

* **core:** hoist external runtime imports from stateless components inlined in dynamic blocks ([6f240e2](https://github.com/bosens-China/Vue-static-template/commit/6f240e2ed6d0768e6a166fb4a4b86a83a2aa64f4))
* **core:** trace root script origin for STATIC_EVAL_ERROR and support block-arrow local consts ([0803ae9](https://github.com/bosens-China/Vue-static-template/commit/0803ae96d62ec41d4fd6fcb614d49b8850eb103e))


### Performance Improvements

* **vite-plugin:** extract shared __toClass and __toStyle helpers into vendor/dom chunk ([f878e70](https://github.com/bosens-China/Vue-static-template/commit/f878e70a3947a4ba8587aa3b65e6328ab4c322d6))

## [0.16.0](https://github.com/bosens-China/Vue-static-template/compare/v0.15.0...v0.16.0) (2026-12-22)


### Features

* **core:** extract shared @vue-static-template/core/dom runtime and align @vue/reactivity peerDep ([1cf619d](https://github.com/bosens-China/Vue-static-template/commit/1cf619da12c92bea2693a63a63df707270121d24))


### Bug Fixes

* **core:** support v-if/v-else, top-level text, and nested loops in keyed &lt;template v-for&gt; ([9525dcb](https://github.com/bosens-China/Vue-static-template/commit/9525dcb46faa0101aa89a6284c87cc13a6776ecb))
* **diagnostics:** report concrete UNSAFE_REF_USAGE locations and fix static inspect tier ([845f8a7](https://github.com/bosens-China/Vue-static-template/commit/845f8a77ca2d59f28bf548a6179213be83bd3bcb))
* **vite-plugin:** unify strictStatic detection across build and check --full ([7ee99c1](https://github.com/bosens-China/Vue-static-template/commit/7ee99c17a7f0ac2e841651f1b4ec556c57dc59d8))

## [0.15.0](https://github.com/bosens-China/Vue-static-template/compare/v0.14.0...v0.15.0) (2026-12-22)


### Features

* **core:** add PageHeading context, emit callback disambiguation, and clearer composable diagnostics ([430cd0b](https://github.com/bosens-China/Vue-static-template/commit/430cd0bd232750c4f108dfd631e27eec9abafaf3))
* **create-vue-static:** add unified verify script and cleaner cd target output ([c36a481](https://github.com/bosens-China/Vue-static-template/commit/c36a48179092e70cf276b8d71b2e2e405dbda2d1))
* **eslint-plugin:** add safe autofix, Quick Fix suggestions, and exact diagnostic ranges ([cb071f5](https://github.com/bosens-China/Vue-static-template/commit/cb071f5e9764c34e52854d7bf3e85f78b99210b8))
* **markdown:** add schema-agnostic validateFrontmatter hook and tighten peer dependency ([8bfcea3](https://github.com/bosens-China/Vue-static-template/commit/8bfcea3749ad12ae659d2245c0a4391b599535a3))
* **node:** re-export PageHeading and ContentHeading types ([0b4387e](https://github.com/bosens-China/Vue-static-template/commit/0b4387e22641bef73aeea1fc25018b5baa6fa828))
* **vite-plugin:** wire page headings, enhance DevTools with click-to-source, and harden CLI diagnostics ([129c6d6](https://github.com/bosens-China/Vue-static-template/commit/129c6d6d6c268e5582c1c446c3e48527201da72b))

## [0.14.0](https://github.com/bosens-China/Vue-static-template/compare/v0.13.0...v0.14.0) (2026-12-21)


### Features

* **core:** add SFC reactivity inspection, template emit rewriting, usePage narrowing, and watch once ([ca2b1fa](https://github.com/bosens-China/Vue-static-template/commit/ca2b1fa61793c71ec434778e0cba6af709c46a72))
* **create-vue-static:** add zero-interaction scaffolding CLI with minimal and blog templates ([f41a0d3](https://github.com/bosens-China/Vue-static-template/commit/f41a0d32aad4f3b1df1b93dba6d4043b815e3788))
* **eslint-plugin:** add official @vue-static-template/eslint-plugin flat-config bridge package ([16f4b84](https://github.com/bosens-China/Vue-static-template/commit/16f4b8487a92dedd411333934e4a928ec5411658))
* **markdown:** relax Frontmatter constraint to object and type route as HrefStaticRoutePattern ([b48dc3c](https://github.com/bosens-China/Vue-static-template/commit/b48dc3c99e2dfc233f9a881cce592a97d7a0757f))
* **node:** align external compile-macro diagnostics and re-export reactivity inspection helpers ([6a0585c](https://github.com/bosens-China/Vue-static-template/commit/6a0585c702bc1cd3284b66c966f58b71f62d4cc0))
* **vite-plugin:** add dev compiler panel, vue-static inspect CLI, large-image diagnostics, and global route types ([2da320d](https://github.com/bosens-China/Vue-static-template/commit/2da320d0e3cf139346d41c49fbe11aae30bc6947))

## [0.13.0](https://github.com/bosens-China/Vue-static-template/compare/v0.12.0...v0.13.0) (2026-12-21)


### Features

* **core:** align watch batching and deep traversal, add shallowRef/nextTick/usePage/href/checkSfc, and support rawHtml pages ([0c83759](https://github.com/bosens-China/Vue-static-template/commit/0c83759d6dc446e3df137bb3a6ba23e45c33df0c))
* **markdown:** add official @vue-static-template/markdown content extension package ([ed67daf](https://github.com/bosens-China/Vue-static-template/commit/ed67daf02f97d6ab1ce1a8e9e246d0600fec2856))
* **node:** forward routing options, support canonical and validated meta links, and sync reactivity exports ([7574062](https://github.com/bosens-China/Vue-static-template/commit/75740629c9e41686fa02345e544facd3ee029cc5))
* **vite-plugin:** add vue-static check CLI, typed routing/SEO helpers, diagnostics rules, and content extension hooks ([e91c6ff](https://github.com/bosens-China/Vue-static-template/commit/e91c6ff408887f62283eb9e04a77a232a6c11486))

## [0.12.0](https://github.com/bosens-China/Vue-static-template/compare/v0.11.2...v0.12.0) (2026-12-21)


### Features

* **core:** support deep Proxy ref, provable scalar erasure, dynamic DOM preservation, stateless inlining, and required props analysis ([24be64c](https://github.com/bosens-China/Vue-static-template/commit/24be64cbda6a5893a283144b69e19de46ca3ec1c))
* **node:** add entry required props validation, declaration type resolution, and package-root detection ([61a1124](https://github.com/bosens-China/Vue-static-template/commit/61a112422ebd5d29b11e21d50e16e52bb91c951d))
* **vite-plugin:** add multi-layout common CSS grouping, static JS diagnostics, required props check, and tiered dev HMR eviction ([a7584ed](https://github.com/bosens-China/Vue-static-template/commit/a7584ed34f7ec0f0c68b10d7a0b91e770c0d1db4))

## [0.11.2](https://github.com/bosens-China/Vue-static-template/compare/v0.11.1...v0.11.2) (2026-12-20)


### Bug Fixes

* **vite-plugin:** align external PostCSS config lookup with Vite workspace root ([4024667](https://github.com/bosens-China/Vue-static-template/commit/4024667faf5cd60ba519a0022cdcf932fba2e97c))

## [0.11.1](https://github.com/bosens-China/Vue-static-template/compare/v0.11.0...v0.11.1) (2026-12-20)


### Bug Fixes

* **core:** harden AST transforms, reactive codegen, browser bundle isolation, and Oxc metadata helpers ([647aa5d](https://github.com/bosens-China/Vue-static-template/commit/647aa5d2b771cb9a52679fb4c3e7e65e34aa70fb))
* **node,vite-plugin:** declare direct runtime dependencies and sync workspace lockfile ([1696d6d](https://github.com/bosens-China/Vue-static-template/commit/1696d6d947edbdf6f9938bce28d97b1217d78e13))
* **node:** harden static TS data epoch isolation, import.meta rewriting, HTML shell scan, and dynamic imports ([9913ef2](https://github.com/bosens-China/Vue-static-template/commit/9913ef271563258433e31347375157d7d733c028))
* **site:** deduplicate clipboard helpers, harden dialog and playground lifecycle, and escape llms markdown ([554832c](https://github.com/bosens-China/Vue-static-template/commit/554832c9fa69adde46952aa4838c148504bb790b))
* **vite-plugin:** harden CSS URL and at-rule bundling, dev base routing, HMR cache reset, and path normalization ([d5e6cc7](https://github.com/bosens-China/Vue-static-template/commit/d5e6cc78cff9bf27bdde349d5a16187bf0c81777))

## [0.11.0](https://github.com/bosens-China/Vue-static-template/compare/v0.10.0...v0.11.0) (2026-12-20)


### Features

* **core,vite-plugin:** optimize Oxc 0.163 and Vite 8.4 builds, emit readable names, and add dev CSS HMR ([29cc24e](https://github.com/bosens-China/Vue-static-template/commit/29cc24e0b757b6642fa765a12924fbee8d156ccb))
* **node:** cache batch compilation, forward resolveAssetUrl, and guard compile-time macro imports ([9e78e29](https://github.com/bosens-China/Vue-static-template/commit/9e78e290f066e66f0cf25d43f7f9bcba2f91d398))

## [0.10.0](https://github.com/bosens-China/Vue-static-template/compare/v0.9.0...v0.10.0) (2026-12-19)


### Features

* **core,vite-plugin:** bundle production CSS into common and per-page outputs ([74e5633](https://github.com/bosens-China/Vue-static-template/commit/74e563361bdf550256cc65c02b15597952d6cfc7))
* **vite-plugin:** warn on bare side-effect vendor imports in business JS ([6e0db4d](https://github.com/bosens-China/Vue-static-template/commit/6e0db4d65e36dd0bba59d9b862d09334acfdcbe3))

## [0.9.0](https://github.com/bosens-China/Vue-static-template/compare/v0.8.0...v0.9.0) (2026-12-19)


### Features

* **core,node,vite-plugin:** export TemplateRef from reactivity subpaths and align core browser export ([a4de963](https://github.com/bosens-China/Vue-static-template/commit/a4de963a81903295fb648dd0103a488083b23541))

## [0.8.0](https://github.com/bosens-China/Vue-static-template/compare/v0.7.0...v0.8.0) (2026-12-19)


### Features

* **core,node:** reject runtime 'vue' imports and stop rewriting 'vue' in composables ([a0d8daf](https://github.com/bosens-China/Vue-static-template/commit/a0d8daf22cd7324d625674edde2f954fc6f62981))


### Bug Fixes

* **vite-plugin:** stop hijacking vue and enforce single reactivity instance in dev and build ([ac83694](https://github.com/bosens-China/Vue-static-template/commit/ac836949f6510e5ec14820b1f774cf4218ccf74a))

## [0.7.0](https://github.com/bosens-China/Vue-static-template/compare/v0.6.2...v0.7.0) (2026-12-19)


### Features

* **core:** support build-time static expressions in definePageMeta ([b71b081](https://github.com/bosens-China/Vue-static-template/commit/b71b0813924175a65b1a69a82fc72d1c1ff86653))
* **site:** add zero-JS doc visual components and enrich guide content ([794ea5a](https://github.com/bosens-China/Vue-static-template/commit/794ea5ab0873229e989209872976bcbee134b3e7))
* **site:** default theme mode to auto with three-state switcher ([07a3a59](https://github.com/bosens-China/Vue-static-template/commit/07a3a59147706756cddbf737f7c20db0e72bf84f))
* **vite-plugin:** warn on large client inline data and duplicate variants in build ([56bd3d3](https://github.com/bosens-China/Vue-static-template/commit/56bd3d397d06b82c251125d898a6f7b0a3e00a9c))


### Bug Fixes

* **core:** reject child components in dynamic blocks and forward layout props ([55b9e7e](https://github.com/bosens-China/Vue-static-template/commit/55b9e7e412cb997b0cf55df9eb4519dc06438b0d))

## [0.6.2](https://github.com/bosens-China/Vue-static-template/compare/v0.6.1...v0.6.2) (2026-12-19)


### Bug Fixes

* **core:** transitively retain prop-derived consts and scan dynamic render functions ([0da0119](https://github.com/bosens-China/Vue-static-template/commit/0da0119d7ef1d26f84bf12892e2038e05812f346))

## [0.6.1](https://github.com/bosens-China/Vue-static-template/compare/v0.6.0...v0.6.1) (2026-12-19)


### Bug Fixes

* **vite-plugin:** isolate browser-external and transitive local chunks and refine Speculation Rules ([92840c5](https://github.com/bosens-China/Vue-static-template/commit/92840c5fb7447fb558cdf9abc486e75c7da2829c))


### Performance Improvements

* **site:** exclude playground and llms.txt from prerender, deduplicate preset code, and block unused UnoCSS tokens ([ae9c7be](https://github.com/bosens-China/Vue-static-template/commit/ae9c7be5a016cc71d44bc6acf56517ae8f2cd481))

## [0.6.0](https://github.com/bosens-China/Vue-static-template/compare/v0.5.0...v0.6.0) (2026-12-19)


### Features

* **core:** support script setup shared CSS, static assets, and Vite query imports ([795b62e](https://github.com/bosens-China/Vue-static-template/commit/795b62e364f595494ae20a1b54b0a5902cb2710d))
* **node:** support shared CSS, static assets, client types, and CompilePageCache ([14bb787](https://github.com/bosens-China/Vue-static-template/commit/14bb787e2fb673be5187991ec5d59175c37ed507))
* **vite-plugin:** support shared CSS, CSS url() rewriting, static assets, and remove markdown helpers ([45d5bb1](https://github.com/bosens-China/Vue-static-template/commit/45d5bb1b6b187bf1f22379f71257747ea73bb859))

## [0.5.0](https://github.com/bosens-China/Vue-static-template/compare/v0.4.3...v0.5.0) (2026-12-18)


### Features

* **core:** add CompilePageCache and macro type resolution via @vue/compiler-sfc ([10f06ca](https://github.com/bosens-China/Vue-static-template/commit/10f06ca7f0049070cee9e5fdbb10b5c8580065f1))
* **core:** support component v-model, reactive parent-to-child props, and static slot names ([5083e0b](https://github.com/bosens-China/Vue-static-template/commit/5083e0b90fa9945d32c5425113dd02f3ec497ec5))
* **vite-plugin:** wire CompilePageCache and cross-page component script variant deduplication ([4727045](https://github.com/bosens-China/Vue-static-template/commit/4727045037ca42ab53a473043d3285a5b83d3ca9))

## [0.4.3](https://github.com/bosens-China/Vue-static-template/compare/v0.4.2...v0.4.3) (2026-12-18)


### Bug Fixes

* **core:** normalize colon defineEmits event names to valid callback identifiers ([5dbfd3e](https://github.com/bosens-China/Vue-static-template/commit/5dbfd3ebe38d3c2057e15770490eac0fc778f7e6))
* **core:** prune unreachable refs and non-immediate watchers after static v-if pruning ([5cdfee5](https://github.com/bosens-China/Vue-static-template/commit/5cdfee5a88f91e95eb1c99f9b58e6fb0efb53311))

## [0.4.2](https://github.com/bosens-China/Vue-static-template/compare/v0.4.1...v0.4.2) (2026-12-18)


### Bug Fixes

* **core,vite-plugin:** deduplicate cross-page component CSS and scope IDs ([8f1c039](https://github.com/bosens-China/Vue-static-template/commit/8f1c0393aced1038e636a980d5995ec2ea02b6d3))
* **core:** balance scoped CSS pseudo scanning, parenthesize ?? expressions, and mark computed() pure ([538765b](https://github.com/bosens-China/Vue-static-template/commit/538765bf3df3c5e1d5527a9d08bef97b64473aa1))
* resolve workspace self-imports and custom aliases locally and isolate reactivity chunk ([03663ee](https://github.com/bosens-China/Vue-static-template/commit/03663ee17bf00c7ed5d0ae8794c136cdfa6e67b4))

## [0.4.1](https://github.com/bosens-China/Vue-static-template/compare/v0.4.0...v0.4.1) (2026-12-18)


### Bug Fixes

* **core:** allow pure Set, Map, and RegExp constructors in static evaluation ([76dae99](https://github.com/bosens-China/Vue-static-template/commit/76dae99aefd19192ba68d28b3e961744d36264dd))
* **core:** preserve data-c root anchor for template and slot fragment roots ([7b9574d](https://github.com/bosens-China/Vue-static-template/commit/7b9574dd7fdb6f41f25e93de545bd1855c848717))
* **core:** support nested v-for in dynamic template codegen ([f6afe12](https://github.com/bosens-China/Vue-static-template/commit/f6afe122ebc3afcb3eeaf9afd40635fe6e5f645c))
* **vite-plugin:** export full reactivity barrel in dev mode ([022dd47](https://github.com/bosens-China/Vue-static-template/commit/022dd4750ee8ada39d823cd0c18de75d3bd2c850))

## [0.4.0](https://github.com/bosens-China/Vue-static-template/compare/v0.3.0...v0.4.0) (2026-12-18)


### Features

* **node:** emit browser utils modules and forward static-child warnings ([a9d5482](https://github.com/bosens-China/Vue-static-template/commit/a9d54821f40b8cd5dbfeabf8741d48011f205071))


### Bug Fixes

* **core:** harden SFC TS syntax, RefSymbol types, utils imports, variants, and DOM codegen ([4fc0f2e](https://github.com/bosens-China/Vue-static-template/commit/4fc0f2e736d98abefb5239d17ff5fb6b8d57dc5a))
* **vite-plugin:** isolate component variants, bundle utils, emit warnings, and resolve relative CSS `@import` ([4a1707d](https://github.com/bosens-China/Vue-static-template/commit/4a1707dc70c0d6bf7576e737a92e952e45174254))

## [0.3.0](https://github.com/bosens-China/Vue-static-template/compare/v0.2.0...v0.3.0) (2026-12-18)


### Features

* **core:** add on-demand lightweight reactivity runtime and composable compiler support ([f777999](https://github.com/bosens-China/Vue-static-template/commit/f777999ea645b52ba9b6263834a7fd76522109c9))
* **node,vite-plugin:** bundle composables and single-instance reactivity runtime ([fce3e7f](https://github.com/bosens-China/Vue-static-template/commit/fce3e7f7545daf5986a82c3241d6ec002f194fba))

## [0.2.0](https://github.com/bosens-China/Vue-static-template/compare/v0.1.1...v0.2.0) (2026-12-18)


### Features

* export compile-time primitives across packages and isolate vendor chunks ([f890ef3](https://github.com/bosens-China/Vue-static-template/commit/f890ef30761834c532e99ebec1304ed968630486))
* **site:** add zero-dependency site search and migrate SFCs to explicit imports ([0b515c4](https://github.com/bosens-China/Vue-static-template/commit/0b515c42754e6789d8b7658c0149453ececf24c6))
